const express = require('express');
const crypto = require('crypto');
const axios = require('axios');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const config = require('../config');
const store = require('../models/store');
const { requireAuth } = require('../middleware/authMiddleware');
const notificationService = require('../services/notificationService');
const { verifyGoogleIdToken, verifyAppleIdentityToken } = require('../utils/oauthVerifier');
const { generateBase32Secret, verifyTotp, buildOtpAuthUri, buildQrImageUrl } = require('../utils/totp');

// AES-256-GCM sealing for cross-container passwordHash sync inside vaultToken (never exposes raw hash in JWT payload)
function getVaultCipherKey() {
  return crypto.createHash('sha256').update(String(config.jwtSecret || 'auratrade-vault-key')).digest();
}

function sealPasswordHash(passwordHash) {
  if (!passwordHash || typeof passwordHash !== 'string' || passwordHash.startsWith('otp_verified_')) return null;
  try {
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', getVaultCipherKey(), iv);
    const enc = Buffer.concat([cipher.update(passwordHash, 'utf8'), cipher.final()]);
    const tag = cipher.getAuthTag();
    return `${iv.toString('base64url')}.${tag.toString('base64url')}.${enc.toString('base64url')}`;
  } catch {
    return null;
  }
}

function unsealPasswordHash(sealed) {
  if (!sealed || typeof sealed !== 'string') return null;
  try {
    const parts = sealed.split('.');
    if (parts.length !== 3) return null;
    const iv = Buffer.from(parts[0], 'base64url');
    const tag = Buffer.from(parts[1], 'base64url');
    const enc = Buffer.from(parts[2], 'base64url');
    const decipher = crypto.createDecipheriv('aes-256-gcm', getVaultCipherKey(), iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(enc), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

function buildAccountVaultToken(user, extra = {}) {
  return jwt.sign({
    id: user.id,
    email: user.email,
    name: user.name,
    phone: user.phone || '',
    authProvider: extra.authProvider !== undefined ? extra.authProvider : (user.authProvider || null),
    minBalance: user.minBalance !== undefined ? user.minBalance : 100,
    tokenVersion: Number(user.tokenVersion || 1),
    passwordSetAt: user.passwordSetAt || null,
    sealedPass: user.passwordSetAt ? sealPasswordHash(user.passwordHash) : null,
    createdAt: user.createdAt
  }, config.jwtSecret, { expiresIn: '90d' });
}

// --- OTP Authentication Routes (Mobile SMS & Email) ---

// Send OTP (Email Verification or SMS Mobile Verification)
router.post('/send-otp', async (req, res) => {
  try {
    const { identifier, purpose = 'register', name, email, phone, password, provider, channel } = req.body;
    const rawDest = (channel === 'sms' ? (phone || identifier || '') : (email || identifier || '')).trim();
    const isSms = channel === 'sms' || (!rawDest.includes('@') && /^\+?[0-9\s\-()]{7,18}$/.test(rawDest));

    if (isSms) {
      if (!rawDest || rawDest.replace(/\D/g, '').length < 7) {
        return res.status(400).json({ success: false, error: 'Please enter a valid phone number for SMS verification.' });
      }
      const existingByPhone = store.findUserByPhone ? await store.findUserByPhone(rawDest) : null;
      const otpData = await store.createOtp({
        identifier: rawDest,
        channel: 'sms',
        purpose,
        name: name || (existingByPhone ? existingByPhone.name : 'Mobile Trader'),
        email: email || (existingByPhone ? existingByPhone.email : ''),
        phone: rawDest,
        password: password || ''
      });
      const smsDelivery = await notificationService.sendSmsOtp(rawDest, otpData.code, purpose);
      if (existingByPhone) {
        store.recordSecurityEvent({
          userId: existingByPhone.id,
          eventType: 'OTP_SENT',
          summary: `SMS OTP requested (${otpData.maskedDestination})`,
          ip: req.ip,
          userAgent: req.headers['user-agent'] || ''
        });
      }
      const otpToken = jwt.sign({
        identifier: rawDest,
        code: otpData.code,
        purpose,
        channel: 'sms',
        phone: rawDest,
        name: name || '',
        password: password || '',
        type: 'otp_session'
      }, config.jwtSecret, { expiresIn: '5m' });
      const exposeDebugOtp = process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT) || process.env.EXPOSE_DEBUG_OTP === 'true';
      return res.json({
        success: true,
        message: `SMS verification code dispatched to ${otpData.maskedDestination}`,
        channel: 'sms',
        maskedDestination: otpData.maskedDestination,
        deliveryStatus: smsDelivery || { delivered: false, method: 'terminal-fallback', destination: otpData.maskedDestination },
        otpToken,
        ...(exposeDebugOtp ? { debugCode: otpData.code } : {}),
        expiresIn: otpData.expiresIn,
        resendCooldown: otpData.resendCooldown,
        isExistingUser: !!existingByPhone
      });
    }

    const targetEmail = (email || identifier || '').trim();
    if (!targetEmail || !targetEmail.includes('@') || !targetEmail.includes('.')) {
      return res.status(400).json({ success: false, error: 'Please enter a valid email address.' });
    }

    const existingUser = await store.findUserByEmail(targetEmail);
    if (purpose === 'register' && existingUser) {
      return res.status(400).json({
        success: false,
        error: 'An account with this email already exists. Please sign in instead.'
      });
    }

    const otpData = await store.createOtp({
      identifier: targetEmail,
      channel: 'email',
      purpose,
      name: name || (existingUser ? existingUser.name : targetEmail.split('@')[0]),
      email: targetEmail,
      phone: phone ? phone.trim() : (existingUser ? existingUser.phone : ''),
      password: password || ''
    });

    // Dispatch real Email notification via Gmail SMTP (port 465 SSL)
    const deliveryStatus = await notificationService.sendEmailOtp(targetEmail, otpData.code, purpose);

    if (config.isProduction && (!deliveryStatus?.delivered || deliveryStatus?.method === 'ethereal')) {
      return res.status(502).json({
        success: false,
        error: `Unable to deliver verification email (${deliveryStatus?.error || 'SMTP delivery failed'}). Please try again.`,
        message: 'Unable to deliver verification email right now. Please check Gmail SMTP settings or try again.',
        detail: deliveryStatus?.error || 'SMTP delivery failed'
      });
    }

    // Sign stateless OTP session token so verification works across all serverless containers & cold starts
    const otpToken = jwt.sign({
      identifier: targetEmail.toLowerCase(),
      code: otpData.code,
      purpose,
      provider: provider || null,
      name: name || (existingUser ? existingUser.name : ''),
      email: targetEmail.toLowerCase(),
      phone: phone ? phone.trim() : (existingUser ? existingUser.phone : ''),
      password: password || '',
      type: 'otp_session'
    }, config.jwtSecret, { expiresIn: '5m' });

    const exposeDebugOtp = process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT) || process.env.EXPOSE_DEBUG_OTP === 'true';

    res.json({
      success: true,
      message: `Verification code sent to ${otpData.maskedDestination}`,
      channel: 'email',
      maskedDestination: otpData.maskedDestination,
      deliveryStatus: {
        delivered: deliveryStatus?.delivered || false,
        method: deliveryStatus?.method || 'smtp',
        destination: targetEmail
      },
      otpToken,
      ...(exposeDebugOtp ? { debugCode: otpData.code } : {}),
      expiresIn: otpData.expiresIn,
      resendCooldown: otpData.resendCooldown,
      isExistingUser: !!existingUser
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Verify OTP
router.post('/verify-otp', async (req, res) => {
  try {
    const { otpToken, password, provider, name } = req.body;
    const identifier = (req.body.identifier || req.body.email || req.body.phone || '').toString().trim();
    const rawCode = req.body.code !== undefined && req.body.code !== null ? String(req.body.code) : '';
    const code = rawCode.replace(/\s+/g, '').trim();
    if (!identifier || !code) {
      return res.status(400).json({ success: false, error: 'Email/phone and 6-digit OTP code are required.' });
    }

    let user;
    try {
      user = await store.verifyOtp({ identifier, code });
    } catch (storeErr) {
      // Serverless container fallback: verify via signed stateless otpToken
      if (otpToken) {
        try {
          const decoded = jwt.verify(otpToken, config.jwtSecret);
          if (
            decoded.type === 'otp_session' &&
            decoded.code === code.toString().trim() &&
            decoded.identifier.toLowerCase() === identifier.toString().trim().toLowerCase()
          ) {
            if (password && !decoded.password) decoded.password = password;
            user = await store.verifyOtpWithPayload(decoded);
          } else {
            throw storeErr;
          }
        } catch (jwtErr) {
          throw storeErr;
        }
      } else {
        throw storeErr;
      }
    }

    // Determine OAuth provider if passed or signed in token
    let oauthProvider = provider;
    if (!oauthProvider && otpToken) {
      try {
        const dec = jwt.decode(otpToken);
        if (dec && dec.provider) oauthProvider = dec.provider;
      } catch (e) { }
    }

    if (oauthProvider) {
      if (oauthProvider === 'google' && !user.googleId) user.googleId = 'g_' + user.id;
      if (oauthProvider === 'apple' && !user.appleSub) user.appleSub = 'a_' + user.id;
      if (!user.authProvider) user.authProvider = oauthProvider;
      if (name && (!user.name || user.name === user.email.split('@')[0])) {
        user.name = name.trim();
      }
      store.save(true);
    }

    // If password was provided on the client and user password isn't set to it, update it immediately
    if (password && password.length >= 6) {
      const salt = await bcrypt.genSalt(10);
      user.passwordHash = await bcrypt.hash(password, salt);
      await store.persistUser(user);
    } else if (oauthProvider) {
      await store.persistUser(user);
    }

    const tokenVersion = Number(user.tokenVersion || 1);
    const token = jwt.sign({
      userId: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone || '',
      authProvider: user.authProvider || oauthProvider || null,
      minBalance: user.minBalance !== undefined ? user.minBalance : 100,
      tokenVersion,
      createdAt: user.createdAt
    }, config.jwtSecret, { expiresIn: '7d' });

    setRefreshCookie(res, user.id, tokenVersion);

    const accountVaultToken = buildAccountVaultToken(user, { authProvider: user.authProvider || oauthProvider || null });

    const portfolio = await store.getPortfolio(user.id);

    console.log(`✅ [AUTH SUCCESS] User authenticated via OTP: ${user.name} (${user.email || user.phone})`);

    res.json({
      success: true,
      token,
      vaultToken: accountVaultToken,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone || '',
        name: user.name,
        authProvider: user.authProvider || oauthProvider || null,
        avatar: user.avatar || null,
        minBalance: user.minBalance !== undefined ? user.minBalance : 100,
        cashBalance: portfolio ? portfolio.cashBalance : 1000,
        traderProfile: user.traderProfile || null,
        createdAt: user.createdAt
      }
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Verify Email OTP Code Only (Step 1 of Registration — verifies email ownership before advancing to next step)
router.post('/verify-email-only', async (req, res) => {
  try {
    const { otpToken } = req.body;
    const identifier = (req.body.identifier || req.body.email || '').toString().trim();
    const cleanCode = String(req.body.code || '').replace(/\s+/g, '').trim();
    if (!identifier || !cleanCode) {
      return res.status(400).json({ success: false, error: 'Email address and verification code are required.' });
    }

    const cleanEmail = identifier.toLowerCase();

    let isValid = false;
    const record = store.otps.get(cleanEmail);
    if (record) {
      if (Date.now() > record.expiresAt) {
        store.otps.delete(cleanEmail);
        return res.status(400).json({ success: false, error: 'Verification code has expired. Please request a new code.' });
      }
      record.attempts = (record.attempts || 0) + 1;
      if (record.attempts > 5) {
        store.otps.delete(cleanEmail);
        return res.status(400).json({ success: false, error: 'Too many incorrect attempts. Please request a new verification code.' });
      }
      if (record.code === cleanCode) {
        isValid = true;
        store.otps.delete(cleanEmail);
      } else {
        const remaining = 5 - record.attempts;
        return res.status(400).json({
          success: false,
          error: `Incorrect verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`
        });
      }
    } else if (otpToken) {
      try {
        const decoded = jwt.verify(otpToken, config.jwtSecret);
        if (
          decoded.type === 'otp_session' &&
          decoded.code === cleanCode &&
          decoded.identifier.toLowerCase() === cleanEmail
        ) {
          isValid = true;
        }
      } catch (jwtErr) {
        return res.status(400).json({ success: false, error: 'Verification code has expired. Please request a new code.' });
      }
    }

    if (!isValid) {
      return res.status(400).json({ success: false, error: 'Invalid or expired verification code. Please request a new code.' });
    }

    const emailVerifiedToken = jwt.sign(
      { email: cleanEmail, verified: true, type: 'email_verified' },
      config.jwtSecret,
      { expiresIn: '30m' }
    );

    res.json({
      success: true,
      verified: true,
      email: cleanEmail,
      emailVerifiedToken
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Register New User (Final step after Email OTP verification)
router.post('/register', async (req, res) => {
  try {
    const { email, password, name, initialBalance, phone, emailVerifiedToken } = req.body;
    if (!email || !password) {
      return res.status(400).json({ success: false, error: 'Email and password are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ success: false, error: 'Password must be at least 6 characters.' });
    }

    if (config.isProduction && !emailVerifiedToken) {
      return res.status(403).json({
        success: false,
        error: 'Email OTP verification is required to create an account. Please verify your 6-digit email code first.'
      });
    }

    let user = await store.findUserByEmail(email);
    if (user && emailVerifiedToken) {
      try {
        const decoded = jwt.verify(emailVerifiedToken, config.jwtSecret);
        if (decoded.type === 'email_verified' && decoded.email === email.trim().toLowerCase()) {
          const salt = await bcrypt.genSalt(10);
          user.passwordHash = await bcrypt.hash(password, salt);
          if (name) user.name = name.trim();
          if (phone) user.phone = phone.trim();
          await store.persistUser(user);
        } else {
          return res.status(400).json({ success: false, error: 'User already exists with this email.' });
        }
      } catch (e) {
        return res.status(400).json({ success: false, error: 'User already exists with this email.' });
      }
    } else {
      user = await store.createUser(email, password, name, initialBalance, phone);
    }
    const tokenVersion = Number(user.tokenVersion || 1);
    const token = jwt.sign({
      userId: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone || '',
      minBalance: user.minBalance !== undefined ? user.minBalance : 100,
      tokenVersion,
      createdAt: user.createdAt
    }, config.jwtSecret, { expiresIn: '7d' });

    setRefreshCookie(res, user.id, tokenVersion);

    const accountVaultToken = buildAccountVaultToken(user);

    const portfolio = await store.getPortfolio(user.id);

    res.status(201).json({
      success: true,
      token,
      vaultToken: accountVaultToken,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone || '',
        name: user.name,
        minBalance: user.minBalance !== undefined ? user.minBalance : 100,
        cashBalance: portfolio.cashBalance,
        traderProfile: user.traderProfile || null,
        createdAt: user.createdAt
      }
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Sign In — Strictly requires a valid password; passwordless is OTP-only
router.post('/login', async (req, res) => {
  try {
    const { identifier, email, phone, password, vaultToken } = req.body;
    const targetIdentifier = (identifier || email || phone || '').trim();

    if (!targetIdentifier) {
      return res.status(400).json({ success: false, error: 'Please enter your email address or mobile number.' });
    }

    if (!password || typeof password !== 'string' || !password.trim()) {
      return res.status(400).json({
        success: false,
        requiresPassword: true,
        error: 'Password is required. Use the OTP sign-in option if you registered without a password.'
      });
    }

    let user = await store.findUserByEmailOrPhone(targetIdentifier, { fresh: true });

    // 1. If user not in container memory, restore from signed vaultToken (supports sealedPass & legacy passwordHash)
    if (!user && vaultToken) {
      try {
        const decodedVault = jwt.verify(vaultToken, config.jwtSecret);
        const vaultHash = unsealPasswordHash(decodedVault.sealedPass) || decodedVault.passwordHash || null;
        if (
          decodedVault.email &&
          decodedVault.email.toLowerCase() === targetIdentifier.toLowerCase() &&
          vaultHash
        ) {
          const isVaultMatch = await bcrypt.compare(password, vaultHash);
          if (isVaultMatch) {
            user = await store.restoreUserFromVault({ ...decodedVault, passwordHash: vaultHash });
            if (user && decodedVault.passwordSetAt && !user.passwordSetAt) {
              user.passwordSetAt = decodedVault.passwordSetAt;
              await store.persistUser(user);
            }
          }
        }
      } catch (vaultErr) { }
    }

    if (!user) {
      return res.status(404).json({
        success: false,
        userNotFound: true,
        error: `No registered account found with '${targetIdentifier}'. Please switch to Create Account to sign up.`
      });
    }

    // Accounts created exclusively via OTP/OAuth cannot have their password overwritten via /login
    if (user.passwordHash && user.passwordHash.startsWith('otp_verified_')) {
      const providerHint = user.authProvider === 'apple'
        ? 'Continue with Apple'
        : user.authProvider === 'google'
          ? 'Continue with Google'
          : 'Forgot password?';
      return res.status(401).json({
        success: false,
        canOtpVerify: true,
        error: `This account does not have a password set yet. Use "${providerHint}" or click "Forgot password?" to set one securely.`
      });
    }

    // Verify the password strictly against the stored bcrypt hash
    let isMatch = user.passwordHash ? await bcrypt.compare(password, user.passwordHash) : false;

    // Cross-container sync: if a serverless container holds a stale/dummy OAuth hash, verify the server-signed sealed vaultToken
    if (!isMatch && vaultToken) {
      try {
        const decodedVault = jwt.verify(vaultToken, config.jwtSecret);
        const vaultHash = unsealPasswordHash(decodedVault.sealedPass) || decodedVault.passwordHash || null;
        const emailMatches =
          decodedVault.email &&
          user.email &&
          decodedVault.email.toLowerCase() === user.email.toLowerCase();
        const vaultVersion = Number(decodedVault.tokenVersion || 1);
        const userVersion = Number(user.tokenVersion || 1);
        const vaultIsNewerOrAuthorized =
          !user.passwordHash ||
          !user.passwordSetAt ||
          vaultVersion >= userVersion ||
          (decodedVault.passwordSetAt && (!user.passwordSetAt || new Date(decodedVault.passwordSetAt) >= new Date(user.passwordSetAt)));

        if (emailMatches && vaultHash && vaultIsNewerOrAuthorized) {
          const isVaultMatch = await bcrypt.compare(password, vaultHash);
          if (isVaultMatch) {
            user.passwordHash = vaultHash;
            user.passwordSetAt = decodedVault.passwordSetAt || new Date().toISOString();
            user.tokenVersion = Math.max(userVersion, vaultVersion);
            await store.persistUser(user);
            isMatch = true;
          }
        }
      } catch (vaultErr) { }
    }

    if (!isMatch) {
      if ((user.authProvider === 'google' || user.authProvider === 'apple') && !user.passwordSetAt) {
        const providerName = user.authProvider === 'apple' ? 'Apple' : 'Google';
        return res.status(401).json({
          success: false,
          canOtpVerify: true,
          error: `This account was created with ${providerName}. Click "Continue with ${providerName}", use Email Verification Code below, or click "Forgot password?" to set a password.`
        });
      }
      return res.status(401).json({
        success: false,
        error: 'Incorrect email or password. Click "Forgot password?" to reset your password.'
      });
    }

    // Enforce RFC-6238 TOTP 2FA challenge if enabled on the account
    if (user.twoFactorEnabled && user.twoFactorSecret) {
      const suppliedTotp = String(req.body?.totpCode || '').trim();
      if (!suppliedTotp) {
        const challengeToken = jwt.sign(
          { userId: user.id, purpose: '2fa_challenge' },
          config.jwtSecret,
          { expiresIn: '5m' }
        );
        return res.json({
          success: true,
          requiresTwoFactor: true,
          challengeToken,
          message: 'Enter the 6-digit code from your authenticator app to complete sign-in.'
        });
      }
      if (!verifyTotp(user.twoFactorSecret, suppliedTotp)) {
        return res.status(401).json({
          success: false,
          requiresTwoFactor: true,
          error: 'Invalid or expired 6-digit authenticator code. Please try again.'
        });
      }
    }

    const tokenVersion = Number(user.tokenVersion || 1);
    const token = jwt.sign({
      userId: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone || '',
      minBalance: user.minBalance !== undefined ? user.minBalance : 100,
      tokenVersion,
      createdAt: user.createdAt
    }, config.jwtSecret, { expiresIn: '7d' });

    setRefreshCookie(res, user.id, tokenVersion);

    const accountVaultToken = buildAccountVaultToken(user);

    const portfolio = await store.getPortfolio(user.id);

    console.log(`✅ [SIGN IN SUCCESS] User logged in: ${user.name} (${targetIdentifier})`);

    res.json({
      success: true,
      token,
      vaultToken: accountVaultToken,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone || '',
        name: user.name,
        twoFactorEnabled: Boolean(user.twoFactorEnabled),
        minBalance: user.minBalance !== undefined ? user.minBalance : 100,
        cashBalance: portfolio.cashBalance,
        traderProfile: user.traderProfile || null,
        createdAt: user.createdAt
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: 'Server login error. Please try again.' });
  }
});

// Verify 6-digit RFC-6238 TOTP code to finish 2FA login challenge
router.post('/verify-2fa', async (req, res) => {
  try {
    const { challengeToken, code } = req.body || {};
    if (!challengeToken || !code) {
      return res.status(400).json({ success: false, error: 'Challenge token and 6-digit authenticator code are required.' });
    }
    let decoded;
    try {
      decoded = jwt.verify(challengeToken, config.jwtSecret);
    } catch {
      return res.status(401).json({ success: false, error: '2FA challenge expired. Please sign in again.' });
    }
    if (decoded.purpose !== '2fa_challenge' || !decoded.userId) {
      return res.status(401).json({ success: false, error: 'Invalid 2FA challenge token.' });
    }
    const user = await store.findUserById(decoded.userId);
    if (!user || !user.twoFactorEnabled || !user.twoFactorSecret) {
      return res.status(401).json({ success: false, error: '2FA is not active on this account.' });
    }
    if (!verifyTotp(user.twoFactorSecret, code)) {
      return res.status(401).json({ success: false, error: 'Invalid 6-digit authenticator code. Please try again.' });
    }
    const tokenVersion = Number(user.tokenVersion || 1);
    const token = jwt.sign({
      userId: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone || '',
      minBalance: user.minBalance !== undefined ? user.minBalance : 100,
      tokenVersion,
      createdAt: user.createdAt
    }, config.jwtSecret, { expiresIn: '7d' });

    setRefreshCookie(res, user.id, tokenVersion);

    const portfolio = await store.getPortfolio(user.id);
    store.recordSecurityEvent({
      userId: user.id,
      eventType: '2FA_VERIFIED',
      summary: 'Completed RFC-6238 TOTP authenticator sign-in',
      ip: req.ip,
      userAgent: req.headers['user-agent'] || ''
    });

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone || '',
        name: user.name,
        twoFactorEnabled: true,
        minBalance: user.minBalance !== undefined ? user.minBalance : 100,
        cashBalance: portfolio.cashBalance,
        traderProfile: user.traderProfile || null,
        createdAt: user.createdAt
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================
// OAuth 2.0 / Social Authentication (Google & Apple)
// =========================================================
async function handleSocialOAuth(req, res, forceProvider = null) {
  try {
    const provider = (forceProvider || req.body.provider || 'google').toLowerCase();
    const { idToken, credential, identityToken, emailVerifiedToken, profile = {}, email, name, avatar, sub } = req.body;

    let verifiedEmail = '';
    let verifiedName = name || '';
    let verifiedSub = sub || '';
    let verifiedAvatar = avatar || null;
    let isCryptographicallyVerified = false;

    const rawToken = idToken || credential || identityToken;
    if (rawToken && typeof rawToken === 'string') {
      if (provider === 'google' && (config.googleClientId || !config.allowUnverifiedOAuth)) {
        const g = await verifyGoogleIdToken(rawToken, config.googleClientId);
        verifiedEmail = g.email;
        if (g.name) verifiedName = g.name;
        if (g.sub) verifiedSub = g.sub;
        if (g.avatar) verifiedAvatar = g.avatar;
        isCryptographicallyVerified = true;
      } else if (provider === 'apple' && (config.appleClientId || !config.allowUnverifiedOAuth)) {
        const a = await verifyAppleIdentityToken(rawToken, config.appleClientId);
        verifiedEmail = a.email;
        if (a.sub) verifiedSub = a.sub;
        isCryptographicallyVerified = true;
      } else if (config.allowUnverifiedOAuth) {
        try {
          const parts = rawToken.split('.');
          if (parts.length === 3) {
            const payloadJson = Buffer.from(parts[1], 'base64').toString('utf8');
            const decoded = JSON.parse(payloadJson);
            if (decoded.email) verifiedEmail = decoded.email;
            if (decoded.name) verifiedName = decoded.name;
            if (decoded.sub) verifiedSub = decoded.sub;
            if (decoded.picture) verifiedAvatar = decoded.picture;
          }
        } catch { }
      }
    }

    // Allow signed server-side email verification token (issued after OTP confirmation)
    if (!isCryptographicallyVerified && emailVerifiedToken && typeof emailVerifiedToken === 'string') {
      try {
        const dec = jwt.verify(emailVerifiedToken, config.jwtSecret);
        if (dec && (dec.emailVerified === true || dec.verified === true) && dec.email) {
          verifiedEmail = String(dec.email).trim().toLowerCase();
          if (dec.name) verifiedName = dec.name;
          isCryptographicallyVerified = true;
        }
      } catch {
        return res.status(401).json({ success: false, error: 'Email verification token is invalid or expired.' });
      }
    }

    if (!isCryptographicallyVerified && config.allowUnverifiedOAuth) {
      if (!verifiedEmail && email) verifiedEmail = email;
      if (profile && typeof profile === 'object') {
        if (!verifiedEmail && profile.email) verifiedEmail = profile.email;
        if (!verifiedName && profile.name) verifiedName = profile.name;
        if (!verifiedSub && profile.id) verifiedSub = profile.id;
        if (!verifiedAvatar && profile.picture) verifiedAvatar = profile.picture;
      }
    }

    if (!config.allowUnverifiedOAuth && !isCryptographicallyVerified) {
      return res.status(401).json({
        success: false,
        error: `Verified ${provider === 'apple' ? 'Apple' : 'Google'} sign-in or email OTP verification is required.`
      });
    }

    // Require a valid email address for social authentication
    if (!verifiedEmail || typeof verifiedEmail !== 'string' || !verifiedEmail.includes('@')) {
      return res.status(400).json({
        success: false,
        error: 'Please enter your account email address to continue.'
      });
    }

    verifiedEmail = verifiedEmail.trim().toLowerCase();
    const authMode = (req.body.mode || req.query.mode || '').toLowerCase();

    // Look up user in database to retrieve the account name that user already created!
    const existingUser = await store.findUserByEmail(verifiedEmail);
    if (authMode === 'signin' && !existingUser) {
      return res.status(404).json({
        success: false,
        userNotFound: true,
        error: `User account not found for ${verifiedEmail}. Please create an account first.`
      });
    }

    if (existingUser && existingUser.name) {
      verifiedName = existingUser.name;
    } else if (!verifiedName) {
      verifiedName = verifiedEmail.split('@')[0].charAt(0).toUpperCase() + verifiedEmail.split('@')[0].slice(1);
    }

    const { user, isNewUser } = await store.findOrCreateOAuthUser({
      provider,
      providerId: verifiedSub || `${provider}_${verifiedEmail}`,
      email: verifiedEmail,
      name: verifiedName,
      avatar: verifiedAvatar
    });

    const tokenVersion = Number(user.tokenVersion || 1);
    const token = jwt.sign({
      userId: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone || '',
      minBalance: user.minBalance !== undefined ? user.minBalance : 100,
      authProvider: user.authProvider || provider,
      tokenVersion,
      createdAt: user.createdAt
    }, config.jwtSecret, { expiresIn: '7d' });

    setRefreshCookie(res, user.id, tokenVersion);

    const accountVaultToken = buildAccountVaultToken(user, { authProvider: user.authProvider || provider });

    const portfolio = await store.getPortfolio(user.id);

    console.log(`✅ [OAUTH SUCCESS] Authenticated via ${provider.toUpperCase()}: ${user.name} (${user.email})`);

    res.json({
      success: true,
      provider,
      isNewUser,
      token,
      vaultToken: accountVaultToken,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone || '',
        name: user.name,
        authProvider: user.authProvider || provider,
        avatar: user.avatar || null,
        minBalance: user.minBalance !== undefined ? user.minBalance : 100,
        cashBalance: portfolio ? portfolio.cashBalance : 1000.00,
        traderProfile: user.traderProfile || null,
        createdAt: user.createdAt
      }
    });
  } catch (err) {
    console.error('OAuth sign-in error:', err);
    res.status(400).json({ success: false, error: err.message || 'OAuth authentication failed.' });
  }
}

router.post('/oauth', (req, res) => handleSocialOAuth(req, res));
router.post('/google', (req, res) => handleSocialOAuth(req, res, 'google'));
router.post('/apple', (req, res) => handleSocialOAuth(req, res, 'apple'));

// Real Google OAuth 2.0 Authorization Code Callback (active when GOOGLE_CLIENT_ID & GOOGLE_CLIENT_SECRET are set)
router.get('/oauth/google/callback', async (req, res) => {
  try {
    const { code, state, error: oauthErr } = req.query;
    if (oauthErr) {
      return res.status(400).send(`Google authentication cancelled or failed: ${String(oauthErr)}`);
    }
    if (!code || !state || !config.googleClientId || !config.googleClientSecret) {
      return res.status(400).send('Google OAuth callback missing required parameters or server credentials.');
    }

    const statePayload = jwt.verify(String(state), config.jwtSecret);
    const openerOrigin = statePayload.origin || '*';
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const host = req.headers['x-forwarded-host'] || req.get('host');
    const redirectUri = `${proto}://${host}/api/auth/oauth/google/callback`;

    const tokenRes = await axios.post('https://oauth2.googleapis.com/token', new URLSearchParams({
      code: String(code),
      client_id: config.googleClientId,
      client_secret: config.googleClientSecret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code'
    }).toString(), {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 6000
    });

    const verified = await verifyGoogleIdToken(tokenRes.data?.id_token, config.googleClientId);
    const { user } = await store.findOrCreateOAuthUser({
      provider: 'google',
      providerId: verified.sub || `google_${verified.email}`,
      email: verified.email,
      name: verified.name || verified.email.split('@')[0],
      avatar: verified.avatar
    });

    const tokenVersion = Number(user.tokenVersion || 1);
    const token = jwt.sign({
      userId: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone || '',
      minBalance: user.minBalance !== undefined ? user.minBalance : 100,
      authProvider: 'google',
      tokenVersion,
      createdAt: user.createdAt
    }, config.jwtSecret, { expiresIn: '7d' });

    setRefreshCookie(res, user.id, tokenVersion);

    const vaultToken = jwt.sign({
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone || '',
      authProvider: 'google',
      minBalance: user.minBalance,
      createdAt: user.createdAt
    }, config.jwtSecret, { expiresIn: '90d' });

    const portfolio = await store.getPortfolio(user.id);
    const userPayload = {
      id: user.id,
      email: user.email,
      phone: user.phone || '',
      name: user.name,
      authProvider: 'google',
      avatar: user.avatar || null,
      minBalance: user.minBalance !== undefined ? user.minBalance : 100,
      cashBalance: portfolio ? portfolio.cashBalance : 1000.00,
      traderProfile: user.traderProfile || null,
      createdAt: user.createdAt
    };

    const scriptData = JSON.stringify({ type: 'AURATRADE_OAUTH_SUCCESS', provider: 'google', token, vaultToken, user: userPayload });
    const safeOrigin = JSON.stringify(openerOrigin);
    res.setHeader('Content-Type', 'text/html');
    res.send(`<!DOCTYPE html><html><body style="font-family:sans-serif;text-align:center;padding:2rem;">Authenticating...<script>(function(){var p=${scriptData};try{localStorage.setItem('auratrade_oauth_bridge',JSON.stringify({ts:Date.now(),payload:p}));}catch(e){}try{if(typeof BroadcastChannel!=='undefined'){var ch=new BroadcastChannel('auratrade_auth');ch.postMessage(p);ch.close();}}catch(e){}if(window.opener){try{window.opener.postMessage(p,${safeOrigin});}catch(e){try{window.opener.postMessage(p,'*');}catch(e2){}}setTimeout(function(){window.close();},180);}else{window.location.href='/';}})();</script></body></html>`);
  } catch (err) {
    console.error('Google OAuth callback error:', err.message);
    res.status(400).send(`Google Sign-In failed: ${err.message}`);
  }
});

// Authentic OAuth 2.0 Popup Window (Google & Apple)
router.get('/oauth/popup', async (req, res) => {
  try {
    const provider = (req.query.provider || 'google').toLowerCase();
    const authMode = (req.query.mode || 'signin').toLowerCase();
    const openerOrigin = String(req.query.origin || '');
    const isGoogle = provider !== 'apple';
    const isRegister = authMode === 'register';

    // If real Google OAuth credentials are set on the server, redirect directly to Google's official consent screen
    if (isGoogle && config.googleClientId && config.googleClientSecret) {
      const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
      const host = req.headers['x-forwarded-host'] || req.get('host');
      const redirectUri = `${proto}://${host}/api/auth/oauth/google/callback`;
      const state = jwt.sign({ origin: openerOrigin || '*', mode: authMode, provider: 'google' }, config.jwtSecret, { expiresIn: '10m' });
      const googleUrl = `https://accounts.google.com/o/oauth2/v2/auth?client_id=${encodeURIComponent(config.googleClientId)}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&scope=${encodeURIComponent('openid email profile')}&state=${encodeURIComponent(state)}&prompt=select_account`;
      return res.redirect(googleUrl);
    }

    const requireOtpVerification = !config.allowUnverifiedOAuth;
    const accounts = config.allowUnverifiedOAuth ? await store.searchUserAccounts({ provider, limit: 5 }) : [];

    const pageTitle = isRegister
      ? (isGoogle ? 'Create your Google Account - AuraTrade' : 'Create an Apple ID - AuraTrade')
      : (isGoogle ? 'Sign in - Google Accounts' : 'Sign in with Apple ID');

    const headingText = isRegister
      ? (isGoogle ? 'Create account with Google' : 'Create account with Apple ID')
      : (isGoogle ? 'Sign in with Google' : 'Sign in with Apple ID');

    const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${pageTitle}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: ${isGoogle ? "'Google Sans', Roboto, Arial, sans-serif" : "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Segoe UI', Roboto, sans-serif"};
      background: ${isGoogle ? '#ffffff' : '#000000'};
      color: ${isGoogle ? '#202124' : '#f5f5f7'};
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      padding: 1.5rem;
    }
    .auth-card {
      width: 100%;
      max-width: 440px;
      background: ${isGoogle ? '#ffffff' : '#161617'};
      border: 1px solid ${isGoogle ? '#dadce0' : '#2d2d2f'};
      border-radius: ${isGoogle ? '12px' : '16px'};
      padding: 2.2rem 2rem;
      box-shadow: ${isGoogle ? '0 4px 12px rgba(60,64,67,0.15)' : '0 8px 24px rgba(0,0,0,0.5)'};
      text-align: center;
    }
    .brand-logo {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 1rem;
    }
    h1 {
      font-size: 1.45rem;
      font-weight: ${isGoogle ? '500' : '600'};
      color: ${isGoogle ? '#202124' : '#f5f5f7'};
      margin-bottom: 0.35rem;
      letter-spacing: -0.01em;
    }
    p.subtitle {
      font-size: 0.95rem;
      color: ${isGoogle ? '#5f6368' : '#86868b'};
      margin-bottom: 1.5rem;
    }
    .account-list {
      display: flex;
      flex-direction: column;
      gap: 0.5rem;
      margin-bottom: 1.2rem;
      text-align: left;
    }
    .account-item {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.75rem 0.85rem;
      border: 1px solid ${isGoogle ? '#dadce0' : '#333336'};
      border-radius: 8px;
      background: ${isGoogle ? '#ffffff' : '#1c1c1e'};
      cursor: pointer;
      transition: all 0.15s ease;
      color: ${isGoogle ? '#202124' : '#f5f5f7'};
      text-decoration: none;
      width: 100%;
    }
    .account-item:hover {
      background: ${isGoogle ? '#f8f9fa' : '#2c2c2e'};
      border-color: ${isGoogle ? '#1a73e8' : '#0071e3'};
    }
    .avatar {
      width: 36px;
      height: 36px;
      border-radius: 50%;
      background: ${isGoogle ? '#1a73e8' : '#ffffff'};
      color: ${isGoogle ? '#ffffff' : '#000000'};
      display: flex;
      align-items: center;
      justify-content: center;
      font-weight: 600;
      font-size: 0.95rem;
      flex-shrink: 0;
    }
    .account-info {
      flex: 1;
      min-width: 0;
    }
    .account-name {
      font-size: 0.88rem;
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .account-email {
      font-size: 0.76rem;
      color: ${isGoogle ? '#5f6368' : '#86868b'};
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .divider {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin: 1rem 0;
      color: ${isGoogle ? '#5f6368' : '#86868b'};
      font-size: 0.75rem;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .divider::before, .divider::after {
      content: '';
      flex: 1;
      height: 1px;
      background: ${isGoogle ? '#dadce0' : '#333336'};
    }
    .form-group {
      margin-bottom: 0.85rem;
      text-align: left;
    }
    label {
      display: block;
      font-size: 0.78rem;
      color: ${isGoogle ? '#5f6368' : '#86868b'};
      margin-bottom: 0.35rem;
      font-weight: 500;
    }
    input {
      width: 100%;
      padding: 0.75rem 0.85rem;
      border: 1px solid ${isGoogle ? '#dadce0' : '#333336'};
      border-radius: 6px;
      background: ${isGoogle ? '#ffffff' : '#1c1c1e'};
      color: ${isGoogle ? '#202124' : '#f5f5f7'};
      font-size: 0.9rem;
      outline: none;
      transition: border-color 0.15s ease;
    }
    input:focus {
      border-color: ${isGoogle ? '#1a73e8' : '#0071e3'};
      box-shadow: 0 0 0 2px ${isGoogle ? 'rgba(26,115,232,0.2)' : 'rgba(0,113,227,0.3)'};
    }
    .btn-submit {
      width: 100%;
      padding: 0.8rem;
      border: none;
      border-radius: 6px;
      background: ${isGoogle ? '#1a73e8' : '#0071e3'};
      color: #ffffff;
      font-size: 0.92rem;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s ease;
      margin-top: 0.5rem;
    }
    .btn-submit:hover {
      background: ${isGoogle ? '#1557b0' : '#0077ed'};
    }
    .btn-submit:disabled {
      opacity: 0.6;
      cursor: not-allowed;
    }
    .footer-note {
      margin-top: 1.5rem;
      font-size: 0.75rem;
      color: ${isGoogle ? '#5f6368' : '#86868b'};
      line-height: 1.4;
    }
    .error-box {
      display: none;
      padding: 0.6rem 0.75rem;
      margin-bottom: 1rem;
      border-radius: 6px;
      background: rgba(239, 68, 68, 0.1);
      border: 1px solid rgba(239, 68, 68, 0.3);
      color: #ef4444;
      font-size: 0.8rem;
      text-align: left;
    }
  </style>
</head>
<body>
  <div class="auth-card">
    <div class="brand-logo">
      ${isGoogle ? `
        <svg viewBox="0 0 24 24" width="40" height="40">
          <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/>
          <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"/>
          <path fill="#FBBC05" d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.16 0 9.97 0 12s.45 3.84 1.25 5.42l4.03-3.15z"/>
          <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"/>
        </svg>
      ` : `
        <svg viewBox="0 0 24 24" width="44" height="44" fill="#ffffff" aria-hidden="true">
          <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 4.18c.63-.78 1.06-1.86.94-2.94-.92.04-2.02.61-2.68 1.39-.58.68-1.1 1.77-.96 2.83 1.03.08 2.07-.5 2.7-1.28z"/>
        </svg>
      `}
    </div>

    <h1>${headingText}</h1>
    <p class="subtitle">to continue to <strong>AuraTrade Workstation</strong></p>

    <div id="errorBox" class="error-box"></div>
    <div id="infoBox" style="display:none;padding:0.6rem 0.75rem;margin-bottom:0.9rem;border-radius:6px;background:rgba(16,185,129,0.12);border:1px solid rgba(16,185,129,0.35);color:${isGoogle ? '#047857' : '#34d399'};font-size:0.8rem;text-align:left;"></div>

    ${!isRegister && accounts && accounts.length > 0 ? `
      <div class="account-list">
        ${accounts.map(acc => `
          <button type="button" class="account-item" onclick="submitAuth('${acc.email.replace(/'/g, "\\'")}', '${(acc.name || '').replace(/'/g, "\\'")}')">
            <div class="avatar">${(acc.name || acc.email).charAt(0).toUpperCase()}</div>
            <div class="account-info">
              <div class="account-name">${acc.name}</div>
              <div class="account-email">${acc.email}</div>
            </div>
          </button>
        `).join('')}
      </div>
      <div class="divider">or enter account</div>
    ` : ''}

    <form id="oauthForm" onsubmit="handleFormSubmit(event)">
      <div class="form-group">
        <label for="emailInput">${isGoogle ? 'Google Email Address' : 'Apple ID / Email'}</label>
        <input type="email" id="emailInput" required placeholder="${isGoogle ? 'name@gmail.com' : 'name@icloud.com'}" autofocus />
      </div>
      <div class="form-group" id="nameGroup">
        <label for="nameInput">Full Name (Optional)</label>
        <input type="text" id="nameInput" placeholder="Your Name" />
      </div>
      <div class="form-group" id="otpCodeGroup" style="display:none;">
        <label for="otpCodeInput">6-Digit Email Verification Code</label>
        <input type="text" id="otpCodeInput" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="Enter 6-digit code sent to your inbox" />
        <div style="display:flex;justify-content:space-between;align-items:center;margin-top:0.45rem;font-size:0.75rem;">
          <button type="button" id="resendOtpBtn" onclick="resendOtpCode()" style="background:none;border:none;padding:0;color:${isGoogle ? '#1a73e8' : '#38bdf8'};font-weight:600;cursor:pointer;">Resend code</button>
          <button type="button" onclick="resetToEmailStep()" style="background:none;border:none;padding:0;color:${isGoogle ? '#5f6368' : '#86868b'};cursor:pointer;">Change email</button>
        </div>
      </div>
      <button type="submit" id="submitBtn" class="btn-submit">
        ${requireOtpVerification ? 'Send Verification Code' : headingText}
      </button>
    </form>

    <div style="margin-top: 1rem; font-size: 0.8rem; text-align: center;">
      ${isRegister ? `
        <span style="color: ${isGoogle ? '#5f6368' : '#86868b'};">Already have an account?</span>
        <a href="/api/auth/oauth/popup?provider=${provider}&mode=signin&origin=${encodeURIComponent(openerOrigin)}" style="color: ${isGoogle ? '#1a73e8' : '#0071e3'}; font-weight: 600; text-decoration: none; margin-left: 4px;">Sign in &rarr;</a>
      ` : `
        <span style="color: ${isGoogle ? '#5f6368' : '#86868b'};">Don't have an account?</span>
        <a href="/api/auth/oauth/popup?provider=${provider}&mode=register&origin=${encodeURIComponent(openerOrigin)}" style="color: ${isGoogle ? '#1a73e8' : '#0071e3'}; font-weight: 600; text-decoration: none; margin-left: 4px;">Create one &rarr;</a>
      `}
    </div>

    <p class="footer-note">
      To continue, ${isGoogle ? 'Google' : 'Apple'} will share your name and email address with AuraTrade. See our Privacy Policy.
    </p>
  </div>

  <script>
    const requireOtp = ${requireOtpVerification ? 'true' : 'false'};
    const targetOpenerOrigin = ${JSON.stringify(openerOrigin || '')} || window.location.origin;
    let pendingOtpToken = '';

    function resetToEmailStep() {
      pendingOtpToken = '';
      document.getElementById('otpCodeGroup').style.display = 'none';
      document.getElementById('emailInput').readOnly = false;
      document.getElementById('otpCodeInput').required = false;
      document.getElementById('otpCodeInput').value = '';
      var infoBox = document.getElementById('infoBox');
      var errorBox = document.getElementById('errorBox');
      if (infoBox) infoBox.style.display = 'none';
      if (errorBox) errorBox.style.display = 'none';
      var submitBtn = document.getElementById('submitBtn');
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = requireOtp ? 'Send Verification Code' : '${headingText}';
      }
      document.getElementById('emailInput').focus();
    }

    async function resendOtpCode() {
      const email = document.getElementById('emailInput').value;
      const name = document.getElementById('nameInput').value;
      pendingOtpToken = '';
      await submitAuth(email, name);
    }

    async function completePopupLogin(data, submitBtn) {
      const msg = {
        type: 'AURATRADE_OAUTH_SUCCESS',
        provider: '${provider}',
        token: data.token,
        vaultToken: data.vaultToken,
        user: data.user
      };
      try { localStorage.setItem('auratrade_oauth_bridge', JSON.stringify({ ts: Date.now(), payload: msg })); } catch (e) {}
      try {
        if (typeof BroadcastChannel !== 'undefined') {
          const ch = new BroadcastChannel('auratrade_auth');
          ch.postMessage(msg);
          ch.close();
        }
      } catch (e) {}

      if (window.opener) {
        try {
          window.opener.postMessage(msg, targetOpenerOrigin);
        } catch (e) {}
        try {
          window.opener.postMessage(msg, '*');
        } catch (e) {}
        if (submitBtn) submitBtn.textContent = 'Success! Returning to app...';
        setTimeout(() => window.close(), 180);
      } else {
        try { localStorage.setItem('auratrade_token', data.token); } catch (e) {}
        window.location.href = '/';
      }
    }

    async function submitAuth(email, name) {
      const errorBox = document.getElementById('errorBox');
      const infoBox = document.getElementById('infoBox');
      const submitBtn = document.getElementById('submitBtn');
      if (errorBox) errorBox.style.display = 'none';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = requireOtp && !pendingOtpToken ? 'Sending code...' : 'Authenticating...';
      }

      try {
        if (requireOtp && !pendingOtpToken) {
          const otpRes = await fetch('/api/auth/send-otp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              identifier: email.trim(),
              email: email.trim(),
              name: name ? name.trim() : undefined,
              provider: '${provider}',
              purpose: '${authMode}' === 'register' ? 'register' : 'login'
            })
          });
          const otpJson = await otpRes.json();
          if (!otpJson.success) {
            throw new Error(otpJson.error || 'Could not send verification code.');
          }
          pendingOtpToken = otpJson.otpToken;
          document.getElementById('otpCodeGroup').style.display = 'block';
          document.getElementById('emailInput').readOnly = true;
          document.getElementById('otpCodeInput').required = true;
          document.getElementById('otpCodeInput').focus();
          if (infoBox) {
            infoBox.textContent = 'A 6-digit verification code was sent to ' + email.trim() + '. Check your inbox (or spam folder) and enter it below.';
            infoBox.style.display = 'block';
          }
          if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.textContent = 'Verify Code & Continue';
          }
          return;
        }

        if (requireOtp && pendingOtpToken) {
          const codeVal = (document.getElementById('otpCodeInput').value || '').replace(/\s+/g, '').trim();
          if (!codeVal || codeVal.length < 4) {
            throw new Error('Please enter the 6-digit verification code sent to your email.');
          }
          const verRes = await fetch('/api/auth/verify-otp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              identifier: email.trim(),
              email: email.trim(),
              name: name ? name.trim() : undefined,
              code: codeVal,
              otpToken: pendingOtpToken,
              provider: '${provider}',
              purpose: '${authMode}' === 'register' ? 'register' : 'login'
            })
          });
          const verJson = await verRes.json();
          if (!verJson.success) {
            throw new Error(verJson.error || 'Invalid or expired verification code.');
          }
          return completePopupLogin(verJson, submitBtn);
        }

        const res = await fetch('/api/auth/oauth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: '${provider}',
            email: email.trim(),
            name: name ? name.trim() : undefined,
            mode: '${authMode}'
          })
        });

        const data = await res.json();
        if (!data.success) {
          throw new Error(data.error || 'Authentication failed.');
        }

        return completePopupLogin(data, submitBtn);
      } catch (err) {
        if (errorBox) {
          if (err.message && err.message.toLowerCase().includes('not found')) {
            errorBox.innerHTML = '<span>' + (err.message || 'User account not found.') + '</span><div style="margin-top: 6px;"><a href="/api/auth/oauth/popup?provider=${provider}&mode=register&origin=' + encodeURIComponent(targetOpenerOrigin) + '" style="color: ${isGoogle ? '#1a73e8' : '#38bdf8'}; font-weight: 600; text-decoration: underline;">Switch to Create Account &rarr;</a></div>';
          } else {
            errorBox.textContent = err.message || 'Authentication failed.';
          }
          errorBox.style.display = 'block';
        }
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = (requireOtp && !pendingOtpToken) ? 'Send Verification Code' : (requireOtp ? 'Verify Code & Continue' : '${headingText}');
        }
      }
    }

    function handleFormSubmit(e) {
      e.preventDefault();
      const email = document.getElementById('emailInput').value;
      const name = document.getElementById('nameInput').value;
      submitAuth(email, name);
    }
  </script>
</body>
</html>`;

    res.send(html);
  } catch (err) {
    console.error('Error serving oauth popup:', err);
    res.status(500).send('OAuth popup initialization failed.');
  }
});

// Search database for created accounts (disabled in public production to prevent email enumeration)
router.get('/oauth/accounts', async (req, res) => {
  try {
    const provider = (req.query.provider || 'google').toLowerCase();
    if (!config.allowUnverifiedOAuth) {
      return res.json({ success: true, provider, total: 0, accounts: [] });
    }
    const query = (req.query.q || req.query.query || '').trim();
    const limit = parseInt(req.query.limit, 10) || 12;

    const accounts = await store.searchUserAccounts({ query, provider, limit });

    res.json({
      success: true,
      provider,
      total: accounts.length,
      accounts
    });
  } catch (err) {
    console.error('Error searching oauth accounts:', err);
    res.status(500).json({ success: false, error: 'Failed to search accounts from database.' });
  }
});

// Get Current User
router.get('/me', requireAuth, async (req, res) => {
  try {
    let user = await store.findUserById(req.user.id);
    if (!user && req.user.id) {
      user = await store.rehydrateUserFromToken(req.user);
    }
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });

    const portfolio = await store.getPortfolio(user.id);

    res.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone || '',
        name: user.name,
        authProvider: user.authProvider || null,
        avatar: user.avatar || null,
        minBalance: user.minBalance !== undefined ? user.minBalance : 100,
        cashBalance: portfolio.cashBalance,
        traderProfile: user.traderProfile || null,
        createdAt: user.createdAt
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================
// Forgot Password — Send reset link & OTP code to email
// =========================================================
router.post('/forgot-password', async (req, res) => {
  try {
    const { email } = req.body;
    const targetEmail = (email || '').trim().toLowerCase();

    if (!targetEmail || !targetEmail.includes('@')) {
      return res.status(400).json({ success: false, error: 'Please provide a valid email address.' });
    }

    const user = await store.findUserByEmail(targetEmail);

    const otpData = await store.createOtp({
      identifier: targetEmail,
      channel: 'email',
      purpose: 'reset',
      name: user ? user.name : targetEmail.split('@')[0],
      email: targetEmail
    });

    const resetToken = jwt.sign(
      { userId: user ? user.id : null, email: targetEmail, purpose: 'pwd_reset' },
      config.jwtSecret,
      { expiresIn: '5m' }
    );

    // Send real email with clickable link & 6-digit code via Gmail SMTP
    const deliveryStatus = await notificationService.sendPasswordResetEmail(targetEmail, resetToken, otpData.code);

    const otpToken = jwt.sign({
      identifier: targetEmail.toLowerCase(),
      code: otpData.code,
      purpose: 'reset',
      email: targetEmail.toLowerCase(),
      type: 'otp_session'
    }, config.jwtSecret, { expiresIn: '5m' });

    const exposeDebugOtp = process.env.NODE_ENV === 'test' || Boolean(process.env.NODE_TEST_CONTEXT) || process.env.EXPOSE_DEBUG_OTP === 'true';

    res.json({
      success: true,
      message: `Password reset link & code sent to ${otpData.maskedDestination}`,
      maskedDestination: otpData.maskedDestination,
      deliveryStatus: {
        delivered: deliveryStatus?.delivered || false,
        method: deliveryStatus?.method || 'smtp',
        destination: targetEmail,
        ...(exposeDebugOtp ? { resetUrl: deliveryStatus?.resetUrl } : {})
      },
      otpToken,
      ...(exposeDebugOtp ? { debugCode: otpData.code } : {}),
      expiresIn: otpData.expiresIn,
      resendCooldown: otpData.resendCooldown,
      isExistingUser: !!user
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Verify reset token validity
router.get('/verify-reset-token', async (req, res) => {
  try {
    const { token } = req.query;
    if (!token) return res.status(400).json({ success: false, error: 'Token is required' });
    const decoded = jwt.verify(token, config.jwtSecret);
    if (decoded.purpose !== 'pwd_reset') {
      return res.status(400).json({ success: false, error: 'Invalid reset link' });
    }
    const user = (await store.findUserById(decoded.userId)) || (decoded.email ? await store.findUserByEmail(decoded.email) : null);
    if (!user) return res.status(404).json({ success: false, error: 'User account not found' });
    res.json({
      success: true,
      email: user.email,
      name: user.name
    });
  } catch (err) {
    res.status(400).json({ success: false, error: 'Reset link has expired or is invalid.' });
  }
});

// =========================================================
// Reset Password — Verify Token OR OTP then set new password & login
// =========================================================
router.post('/reset-password', async (req, res) => {
  try {
    const { email, code, token, otpToken, newPassword } = req.body;
    const targetEmail = (email || '').trim().toLowerCase();

    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ success: false, error: 'New password must be at least 8 characters long.' });
    }

    let user = null;

    // 1. If reset token provided (from clicking link in email)
    if (token) {
      try {
        const decoded = jwt.verify(token, config.jwtSecret);
        if (decoded.purpose !== 'pwd_reset') {
          return res.status(400).json({ success: false, error: 'Invalid reset token.' });
        }
        user = await store.findUserById(decoded.userId);
        if (!user && decoded.email) {
          user = await store.findUserByEmail(decoded.email);
        }
      } catch (tokenErr) {
        return res.status(400).json({ success: false, error: 'Password reset link has expired or is invalid. Please request a new one.' });
      }
    } else if (code && targetEmail) {
      // 2. If 6-digit code provided (with stateless otpToken fallback for serverless restarts)
      try {
        user = await store.verifyOtp({ identifier: targetEmail, code });
      } catch (otpErr) {
        if (otpToken) {
          const decodedOtp = jwt.verify(otpToken, config.jwtSecret);
          if (
            decodedOtp.type === 'otp_session' &&
            decodedOtp.purpose === 'reset' &&
            decodedOtp.identifier === targetEmail &&
            String(decodedOtp.code) === String(code).trim()
          ) {
            user = await store.findUserByEmail(targetEmail);
          } else {
            throw otpErr;
          }
        } else {
          throw otpErr;
        }
      }
    } else {
      return res.status(400).json({ success: false, error: 'Valid reset token or 6-digit code with email is required.' });
    }

    if (!user) {
      return res.status(404).json({ success: false, error: 'User account not found.' });
    }

    // Hash and store the new password, rotating tokenVersion to revoke stale sessions
    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(newPassword, salt);
    user.passwordHash = hash;
    user.passwordSetAt = new Date().toISOString();
    user.tokenVersion = Number(user.tokenVersion || 1) + 1;
    await store.persistUser(user);

    // Issue fresh authentication token so user is immediately logged in
    const authToken = jwt.sign({
      userId: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone || '',
      minBalance: user.minBalance !== undefined ? user.minBalance : 100,
      tokenVersion: user.tokenVersion,
      createdAt: user.createdAt
    }, config.jwtSecret, { expiresIn: '7d' });

    setRefreshCookie(res, user.id, user.tokenVersion);

    const portfolio = await store.getPortfolio(user.id);
    console.log(`✅ [PASSWORD RESET SUCCESS] User reset password & signed in: ${user.name} (${user.email})`);

    const accountVaultToken = buildAccountVaultToken(user);

    res.json({
      success: true,
      message: 'Password reset successfully! Welcome back to AuraTrade.',
      token: authToken,
      vaultToken: accountVaultToken,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone || '',
        name: user.name,
        minBalance: user.minBalance !== undefined ? user.minBalance : 100,
        cashBalance: portfolio.cashBalance,
        traderProfile: user.traderProfile || null,
        createdAt: user.createdAt
      }
    });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// =========================================================
// Change Password — For authenticated users who know current password
// =========================================================
router.post('/change-password', requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || newPassword.length < 8) {
      return res.status(400).json({ success: false, error: 'New password must be at least 8 characters.' });
    }

    const user = await store.findUserById(req.user.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
    if (user.rehydratedFromToken) {
      return res.status(401).json({ success: false, error: 'Session restored after server restart. Please sign in again to update your password.' });
    }

    // If user has an existing password, verify it first
    if (user.passwordHash && user.passwordHash.length > 20 && !user.passwordHash.startsWith('otp_verified_')) {
      if (!currentPassword) {
        return res.status(400).json({ success: false, error: 'Current password is required.' });
      }
      const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!isMatch) {
        return res.status(401).json({ success: false, error: 'Current password is incorrect.' });
      }
    }

    const salt = await bcrypt.genSalt(12);
    user.passwordHash = await bcrypt.hash(newPassword, salt);
    user.passwordSetAt = new Date().toISOString();
    user.tokenVersion = Number(user.tokenVersion || 1) + 1;
    await store.persistUser(user);

    const freshToken = jwt.sign({
      userId: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone || '',
      minBalance: user.minBalance !== undefined ? user.minBalance : 100,
      tokenVersion: user.tokenVersion,
      createdAt: user.createdAt
    }, config.jwtSecret, { expiresIn: '7d' });
    setRefreshCookie(res, user.id, user.tokenVersion);
    const accountVaultToken = buildAccountVaultToken(user);

    console.log(`✅ [PASSWORD CHANGE] User changed password: ${user.name} (${user.email})`);
    res.json({
      success: true,
      message: 'Password updated successfully.',
      token: freshToken,
      vaultToken: accountVaultToken
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================
// Delete Account — GDPR right-to-erasure, permanently wipes all user data
// =========================================================
router.delete('/account', requireAuth, async (req, res) => {
  try {
    const { password, confirmPhrase } = req.body;

    // Require the user to type a confirmation phrase
    if (confirmPhrase !== 'DELETE MY ACCOUNT') {
      return res.status(400).json({
        success: false,
        error: 'Please type DELETE MY ACCOUNT to confirm permanent account deletion.'
      });
    }

    const user = await store.findUserById(req.user.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
    if (user.rehydratedFromToken) {
      return res.status(401).json({ success: false, error: 'Session restored after server restart. Please sign in again to confirm account deletion.' });
    }

    // If user has a real password (not OTP-created), require it for deletion
    const hasRealPassword = user.passwordHash && !user.passwordHash.startsWith('otp_verified_');
    if (hasRealPassword) {
      if (!password) {
        return res.status(400).json({ success: false, error: 'Please enter your password to confirm account deletion.' });
      }
      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        return res.status(401).json({ success: false, error: 'Incorrect password. Account deletion cancelled.' });
      }
    }

    // Permanently erase all user data & record deletion tombstone
    if (typeof store.deleteUserAccount === 'function') {
      await store.deleteUserAccount(req.user.id);
    } else {
      await store.deleteUser(req.user.id);
    }

    console.log(`🗑️ [ACCOUNT DELETED] User permanently deleted: ${user.name} (${user.email}) — GDPR erasure complete`);
    res.json({
      success: true,
      message: 'Your account and all associated data have been permanently deleted.'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update Profile
router.patch('/profile', requireAuth, async (req, res) => {
  try {
    const { name, phone, minBalance, traderProfile } = req.body;
    const user = await store.findUserById(req.user.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });

    if (name && name.trim()) {
      user.name = name.trim();
    }
    if (phone !== undefined) user.phone = phone.trim();
    if (minBalance !== undefined && !isNaN(parseFloat(minBalance))) {
      user.minBalance = Math.max(0, parseFloat(minBalance));
    }
    if (traderProfile && typeof traderProfile === 'object') {
      user.traderProfile = { ...(user.traderProfile || {}), ...traderProfile };
    }
    await store.persistUser(user);

    const portfolio = await store.getPortfolio(user.id);

    res.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        phone: user.phone || '',
        name: user.name,
        twoFactorEnabled: Boolean(user.twoFactorEnabled),
        minBalance: user.minBalance !== undefined ? user.minBalance : 100,
        cashBalance: portfolio.cashBalance,
        traderProfile: user.traderProfile || null,
        createdAt: user.createdAt
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Provision RFC-6238 TOTP 2FA QR secret (before activation)
router.post('/2fa/setup', requireAuth, async (req, res) => {
  try {
    const user = await store.findUserById(req.user.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
    const secret = generateBase32Secret(20);
    user.pendingTwoFactorSecret = secret;
    await store.persistUser(user);
    const otpauthUri = buildOtpAuthUri({ secret, accountName: user.email || user.name, issuer: 'AuraTrade' });
    const qrCodeUrl = buildQrImageUrl(otpauthUri);
    res.json({
      success: true,
      secret,
      setupKey: secret,
      otpauthUri,
      qrCodeUrl,
      message: 'Scan the QR code in Google Authenticator, Authy, or 1Password and enter the 6-digit code to activate.'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Verify 6-digit code against pending TOTP secret to activate real 2FA
router.post('/2fa/verify-setup', requireAuth, async (req, res) => {
  try {
    const user = await store.findUserById(req.user.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
    const pendingSecret = user.pendingTwoFactorSecret || user.twoFactorSecret;
    if (!pendingSecret) {
      return res.status(400).json({ success: false, error: 'Run 2FA setup first to generate a secret key.' });
    }
    const code = String(req.body?.code || '').trim();
    if (!verifyTotp(pendingSecret, code)) {
      return res.status(400).json({ success: false, error: 'Invalid 6-digit code. Check your authenticator app clock and try again.' });
    }
    user.twoFactorSecret = pendingSecret;
    user.pendingTwoFactorSecret = '';
    user.twoFactorEnabled = true;
    await store.persistUser(user);
    store.recordSecurityEvent({
      userId: user.id,
      eventType: '2FA_ENABLED',
      summary: 'Activated RFC-6238 TOTP Two-Factor Authentication',
      ip: req.ip,
      userAgent: req.headers['user-agent'] || ''
    });
    res.json({
      success: true,
      twoFactorEnabled: true,
      setupKey: user.twoFactorSecret,
      message: 'Two-Factor Authentication (TOTP) is now active on your account.'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Toggle 2FA Authenticator status (RFC-6238 Base32 secret + QR URI; backward-compatible)
router.post('/2fa/toggle', requireAuth, async (req, res) => {
  try {
    const user = await store.findUserById(req.user.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
    user.twoFactorEnabled = !user.twoFactorEnabled;
    if (user.twoFactorEnabled) {
      if (!user.twoFactorSecret || !/^[A-Z2-7]{16,}$/.test(user.twoFactorSecret)) {
        user.twoFactorSecret = generateBase32Secret(20);
      }
    }
    await store.persistUser(user);
    store.recordSecurityEvent({
      userId: user.id,
      eventType: '2FA_TOGGLED',
      summary: user.twoFactorEnabled ? 'Two-Factor Authentication (TOTP) enabled' : 'Two-Factor Authentication disabled',
      ip: req.ip,
      userAgent: req.headers['user-agent'] || ''
    });
    const otpauthUri = user.twoFactorEnabled
      ? buildOtpAuthUri({ secret: user.twoFactorSecret, accountName: user.email || user.name, issuer: 'AuraTrade' })
      : null;
    res.json({
      success: true,
      twoFactorEnabled: Boolean(user.twoFactorEnabled),
      setupKey: user.twoFactorEnabled ? user.twoFactorSecret : null,
      otpauthUri,
      qrCodeUrl: otpauthUri ? buildQrImageUrl(otpauthUri) : null,
      message: user.twoFactorEnabled ? 'Two-Factor Authentication (TOTP) enabled.' : 'Two-Factor Authentication disabled.'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/security-events', requireAuth, async (req, res) => {
  try {
    const events = store.getSecurityEvents ? store.getSecurityEvents(req.user.id, 30) : [];
    res.json({ success: true, events });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.get('/sessions', requireAuth, async (req, res) => {
  try {
    const user = await store.findUserById(req.user.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
    const ua = req.headers['user-agent'] || 'Web Workstation';
    if (!Array.isArray(user.sessions) || user.sessions.length === 0) {
      user.sessions = [
        { id: 'sess_current', device: ua.slice(0, 64), ip: req.ip || '127.0.0.1', active: true, lastSeen: new Date().toISOString() }
      ];
      await store.persistUser(user);
    }
    res.json({ success: true, sessions: user.sessions, tokenVersion: Number(user.tokenVersion || 1) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Real cryptographic session revocation: bumps user.tokenVersion so EVERY prior JWT immediately returns 401
router.post('/sessions/revoke', requireAuth, async (req, res) => {
  try {
    const user = await store.findUserById(req.user.id);
    if (!user) return res.status(404).json({ success: false, error: 'User not found.' });
    const targetId = req.body?.sessionId;
    user.tokenVersion = Number(user.tokenVersion || 1) + 1;
    user.sessions = (user.sessions || []).filter((s) => s.id === 'sess_current' || (targetId && !req.body?.revokeAll && s.id !== targetId));
    if (user.sessions.length === 0) {
      user.sessions = [{ id: 'sess_current', device: String(req.headers['user-agent'] || 'Web Workstation').slice(0, 64), ip: req.ip || '127.0.0.1', active: true, lastSeen: new Date().toISOString() }];
    }
    await store.persistUser(user);

    const freshToken = jwt.sign({
      userId: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone || '',
      minBalance: user.minBalance !== undefined ? user.minBalance : 100,
      tokenVersion: user.tokenVersion,
      createdAt: user.createdAt
    }, config.jwtSecret, { expiresIn: '7d' });

    store.recordSecurityEvent({
      userId: user.id,
      eventType: 'SESSIONS_REVOKED',
      summary: `Invalidated all prior tokens (tokenVersion -> v${user.tokenVersion})`,
      ip: req.ip,
      userAgent: req.headers['user-agent'] || ''
    });

    res.json({
      success: true,
      token: freshToken,
      tokenVersion: user.tokenVersion,
      sessions: user.sessions,
      message: 'All other device sessions have been cryptographically revoked.'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================
// DPDP Act / GDPR Data Rights: Export & Hard Delete Account
// =========================================================
router.get('/me/export', requireAuth, async (req, res) => {
  try {
    const bundle = await store.exportUserData(req.user.id);
    if (!bundle) {
      return res.status(404).json({ success: false, error: 'Account not found.' });
    }
    res.setHeader('Content-Disposition', `attachment; filename="auratrade-data-${req.user.id}.json"`);
    res.json({ success: true, data: bundle });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.delete('/me', requireAuth, async (req, res) => {
  try {
    const { confirmText, password } = req.body || {};
    if (String(confirmText || '').trim().toUpperCase() !== 'DELETE') {
      return res.status(400).json({
        success: false,
        error: 'Please send confirmText: "DELETE" to confirm permanent account deletion.'
      });
    }

    const user = await store.findUserById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, error: 'Account not found.' });
    }

    const hasRealPassword = Boolean(user.passwordHash && user.passwordHash.length > 20 && !user.passwordHash.startsWith('otp_verified_'));
    if (hasRealPassword && !user.authProvider) {
      if (!password) {
        return res.status(400).json({ success: false, error: 'Password is required to delete your account.' });
      }
      const match = await bcrypt.compare(password, user.passwordHash);
      if (!match) {
        return res.status(401).json({ success: false, error: 'Incorrect password.' });
      }
    }

    await store.deleteUserAccount(req.user.id);
    res.json({
      success: true,
      message: 'Your account and all associated portfolio, watchlist, alert, and notification records have been permanently deleted.'
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// =========================================================
// HTTP-Only Refresh Cookie Rotation & Clean Logout
// =========================================================
const parseCookies = (cookieHeader = '') => {
  const out = {};
  String(cookieHeader || '').split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx > 0) {
      out[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim());
    }
  });
  return out;
};

function setRefreshCookie(res, userId, tokenVersion = 1) {
  const refreshJwt = jwt.sign(
    { userId, tokenType: 'refresh', tokenVersion: Number(tokenVersion || 1), jti: crypto.randomUUID() },
    config.jwtSecret,
    { expiresIn: '30d' }
  );
  const attrs = [
    `auratrade_rt=${encodeURIComponent(refreshJwt)}`,
    'HttpOnly',
    'Path=/api/auth',
    'SameSite=Lax',
    `Max-Age=${30 * 24 * 60 * 60}`
  ];
  if (config.isProduction) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

router.post('/refresh', async (req, res) => {
  try {
    const cookies = parseCookies(req.headers.cookie);
    const rt = cookies.auratrade_rt;
    if (!rt) {
      return res.status(401).json({ success: false, error: 'Refresh session cookie missing.' });
    }
    const decoded = jwt.verify(rt, config.jwtSecret);
    if (decoded.tokenType !== 'refresh' || !decoded.userId || store.isUserDeleted?.(decoded.userId)) {
      return res.status(401).json({ success: false, error: 'Invalid refresh token.' });
    }
    const user = await store.findUserById(decoded.userId);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Account no longer exists.' });
    }
    const currentVersion = Number(user.tokenVersion || 1);
    const rtVersion = Number(decoded.tokenVersion || 1);
    if (rtVersion < currentVersion) {
      return res.status(401).json({ success: false, error: 'Session has been revoked. Please sign in again.' });
    }
    const accessToken = jwt.sign(
      { userId: user.id, email: user.email, name: user.name, tokenVersion: currentVersion },
      config.jwtSecret,
      { expiresIn: '7d' }
    );
    setRefreshCookie(res, user.id, currentVersion);
    res.json({ success: true, token: accessToken });
  } catch {
    return res.status(401).json({ success: false, error: 'Expired or invalid refresh token.' });
  }
});

router.post('/logout', (_req, res) => {
  res.setHeader('Set-Cookie', 'auratrade_rt=; HttpOnly; Path=/api/auth; SameSite=Lax; Max-Age=0');
  res.json({ success: true, message: 'Signed out cleanly.' });
});

// =========================================================
// Cloud-Synced Custom Screener Presets (per user account)
// =========================================================
router.get('/screener-presets', requireAuth, async (req, res) => {
  try {
    const presets = await store.getScreenerPresets(req.user.id);
    res.json({ success: true, presets });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.post('/screener-presets', requireAuth, async (req, res) => {
  try {
    const body = req.body || {};
    if (!body.name || !String(body.name).trim()) {
      return res.status(400).json({ success: false, error: 'Preset name is required.' });
    }
    const presets = await store.saveScreenerPreset(req.user.id, body);
    res.json({ success: true, presets });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

router.delete('/screener-presets/:presetId', requireAuth, async (req, res) => {
  try {
    const presets = await store.deleteScreenerPreset(req.user.id, req.params.presetId);
    res.json({ success: true, presets });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// =========================================================
// Cloud-Synced Chart Drawings (per user, symbol + range key)
// =========================================================
router.get('/chart-drawings/:key', requireAuth, async (req, res) => {
  try {
    const key = String(req.params.key || '').trim().slice(0, 48);
    if (!key) return res.status(400).json({ success: false, error: 'Drawing key is required.' });
    const drawings = await store.getChartDrawings(req.user.id, key);
    res.json({ success: true, key, drawings });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

router.put('/chart-drawings/:key', requireAuth, async (req, res) => {
  try {
    const key = String(req.params.key || '').trim().slice(0, 48);
    if (!key) return res.status(400).json({ success: false, error: 'Drawing key is required.' });
    const drawings = await store.saveChartDrawings(req.user.id, key, req.body?.drawings || []);
    res.json({ success: true, key, drawings });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

module.exports = router;
