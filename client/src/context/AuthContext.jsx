import React, { createContext, useState, useEffect } from 'react';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem('auratrade_token') || null;
    } catch {
      return null;
    }
  });
  const [user, setUser] = useState(() => {
    try {
      if (!localStorage.getItem('auratrade_token')) return null;
      const raw = localStorage.getItem('auratrade_user_cache');
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(() => Boolean(token));

  const persistAuthUser = (nextUser) => {
    try {
      if (nextUser && nextUser.id && nextUser.id !== 'usr_institutional_demo') {
        localStorage.setItem('auratrade_user_cache', JSON.stringify(nextUser));
      } else if (!nextUser) {
        localStorage.removeItem('auratrade_user_cache');
      }
    } catch {}
  };

  const applyAuthSession = (nextUser, nextToken) => {
    setUser(nextUser);
    persistAuthUser(nextUser);
    setToken(nextToken);
    try {
      localStorage.setItem('auratrade_token', nextToken);
      localStorage.removeItem('auratrade_logged_out');
    } catch {}
  };

  const updateToken = (nextToken) => {
    if (!nextToken) return;
    setToken(nextToken);
    try {
      localStorage.setItem('auratrade_token', nextToken);
    } catch {}
  };

  const clearAuthSession = () => {
    setUser(null);
    persistAuthUser(null);
    setToken(null);
    try {
      localStorage.removeItem('auratrade_token');
    } catch {}
  };

  useEffect(() => {
    async function initAuth() {
      if (token) {
        try {
          const res = await fetch('/api/auth/me', {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (res.status === 401 || res.status === 403) {
            clearAuthSession();
            setLoading(false);
            return;
          }
          if (res.ok) {
            const data = await res.json();
            if (data.success && data.user) {
              // Avoid overwriting a real signed-in user cache with offline demo fallback during cold starts
              if (data.user.id !== 'usr_institutional_demo' || !localStorage.getItem('auratrade_user_cache')) {
                setUser(data.user);
                persistAuthUser(data.user);
              }
              setLoading(false);
              return;
            }
          }
        } catch (e) {
          console.warn('Transient session check error on reload (keeping session active):', e);
        }
        // Transient cold-start/network error: keep token and any cached user intact
        setLoading(false);
        return;
      }

      persistAuthUser(null);
      setUser(null);
      setLoading(false);
    }

    initAuth();
  }, []);

  const parseJsonSafe = async (res) => {
    try {
      return await res.json();
    } catch {
      return { success: false, error: `Server returned status ${res.status}. Please try again.` };
    }
  };

  // Request 6-Digit OTP via SMS or Email
  const sendOtp = async ({ identifier, channel = 'email', purpose = 'login', name = '', email = '', phone = '', password = '' }) => {
    const dest = (identifier || email || phone || '').trim();
    const res = await fetch('/api/auth/send-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: dest,
        channel,
        purpose,
        name,
        email: email || (channel === 'email' ? dest : ''),
        phone: phone || (channel === 'sms' ? dest : ''),
        password
      })
    });
    const data = await parseJsonSafe(res);
    if (!data.success) {
      throw new Error(data.error || 'Failed to dispatch verification code.');
    }
    return data;
  };

  // Verify 6-Digit OTP and Establish Authenticated Session
  const verifyOtp = async ({ identifier, code, otpToken, name, phone, password, provider }) => {
    const cleanId = identifier ? identifier.trim().toLowerCase() : '';
    const cleanCode = String(code || '').replace(/\s+/g, '').trim();
    const res = await fetch('/api/auth/verify-otp', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: cleanId, email: cleanId, code: cleanCode, otpToken, password, provider, name, phone })
    });
    const data = await parseJsonSafe(res);
    if (!data.success) {
      throw new Error(data.error || 'Verification failed. Please check the 6-digit code.');
    }

    if (data.vaultToken && cleanId) {
      localStorage.setItem('auratrade_vault_' + cleanId, data.vaultToken);
    }

    // Save metadata locally for seamless serverless cold-start resilience
    try {
      if (cleanId && cleanId.includes('@')) {
        const savedAccounts = JSON.parse(localStorage.getItem('auratrade_local_accounts') || '{}');
        savedAccounts[cleanId] = {
          name: name || data.user?.name || cleanId.split('@')[0],
          phone: phone || data.user?.phone || '',
          provider: provider || data.user?.authProvider || null
        };
        localStorage.setItem('auratrade_local_accounts', JSON.stringify(savedAccounts));
      }
    } catch (e) {}

    applyAuthSession(data.user, data.token);
    return data.user;
  };

  const login = async (identifier, password) => {
    // Password is always required for the password-login flow
    if (!password || !password.trim()) {
      throw new Error('Password is required. Use the OTP sign-in option if you registered without a password.');
    }
    const cleanId = identifier.trim().toLowerCase();
    const vaultToken = localStorage.getItem('auratrade_vault_' + cleanId) || '';

    let res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: cleanId, email: cleanId, password, vaultToken })
    });
    let data = await parseJsonSafe(res);

    // If serverless container restarted and lost in-memory state (without MongoDB),
    // automatically re-provision the account if registered from this client
    if (!data.success && data.userNotFound && cleanId.includes('@')) {
      try {
        const savedAccounts = JSON.parse(localStorage.getItem('auratrade_local_accounts') || '{}');
        const accountData = savedAccounts[cleanId];
        if (accountData) {
          const autoRegRes = await fetch('/api/auth/register', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              email: cleanId,
              password,
              name: accountData.name || cleanId.split('@')[0],
              initialBalance: 1000,
              phone: accountData.phone || ''
            })
          });
          const autoRegData = await autoRegRes.json();
          if (autoRegData.success) {
            data = autoRegData;
          }
        }
      } catch (e) {
        // Fall through to standard error handling
      }
    }

    if (!data.success) {
      const err = new Error(data.error || 'Login failed');
      if (data.userNotFound) err.userNotFound = true;
      if (data.requiresPassword) err.requiresPassword = true;
      if (data.canOtpVerify) err.canOtpVerify = true;
      throw err;
    }

    if (data.requiresTwoFactor && data.challengeToken) {
      return { requiresTwoFactor: true, challengeToken: data.challengeToken, message: data.message };
    }

    if (data.vaultToken && cleanId) {
      localStorage.setItem('auratrade_vault_' + cleanId, data.vaultToken);
    }

    applyAuthSession(data.user, data.token);
    return data.user;
  };

  const verifyTwoFactorLogin = async ({ challengeToken, code }) => {
    const res = await fetch('/api/auth/verify-2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeToken, code: String(code || '').trim() })
    });
    const data = await parseJsonSafe(res);
    if (!data.success) {
      throw new Error(data.error || 'Invalid 2FA authenticator code.');
    }
    applyAuthSession(data.user, data.token);
    return data.user;
  };

  const verifyEmailOnly = async ({ identifier, code, otpToken }) => {
    const cleanId = identifier ? identifier.trim().toLowerCase() : '';
    const res = await fetch('/api/auth/verify-email-only', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: cleanId, code, otpToken })
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || 'Verification failed. Please check the code.');
    }
    return data;
  };

  const register = async (email, password, name, initialBalance, phone, emailVerifiedToken = '') => {
    const cleanEmail = email.trim().toLowerCase();
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail, password, name, initialBalance, phone, emailVerifiedToken })
    });
    const data = await parseJsonSafe(res);
    if (!data.success) throw new Error(data.error || 'Registration failed');

    if (data.vaultToken && cleanEmail) {
      localStorage.setItem('auratrade_vault_' + cleanEmail, data.vaultToken);
    }

    // Save metadata locally for seamless serverless cold-start resilience
    try {
      const savedAccounts = JSON.parse(localStorage.getItem('auratrade_local_accounts') || '{}');
      savedAccounts[cleanEmail] = { name, phone };
      localStorage.setItem('auratrade_local_accounts', JSON.stringify(savedAccounts));
    } catch (e) {}

    applyAuthSession(data.user, data.token);
    return data.user;
  };

  const updateProfile = async (payload) => {
    if (!token) throw new Error('Not authenticated');
    const body = typeof payload === 'string' ? { name: payload } : (payload || {});
    const res = await fetch('/api/auth/profile', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to update profile');
    setUser(data.user);
    persistAuthUser(data.user);
    window.dispatchEvent(new CustomEvent('auratrade_user_updated', { detail: data.user }));
    return data.user;
  };

  // Forgot Password — sends reset OTP to email
  const forgotPassword = async (email) => {
    const res = await fetch('/api/auth/forgot-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to send reset code.');
    return data;
  };

  // Reset Password — verify Token or OTP from email then set new password & auto-login
  const resetPassword = async (email, code, newPassword, resetToken = null, otpToken = null) => {
    const res = await fetch('/api/auth/reset-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, code, newPassword, token: resetToken, otpToken })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Password reset failed.');

    if (data.token && data.user) {
      const targetEmail = (email || data.user?.email || '').trim().toLowerCase();
      if (data.vaultToken && targetEmail) {
        localStorage.setItem('auratrade_vault_' + targetEmail, data.vaultToken);
      }
      applyAuthSession(data.user, data.token);
    }
    return data;
  };

  const verifyResetToken = async (resetToken) => {
    const res = await fetch(`/api/auth/verify-reset-token?token=${encodeURIComponent(resetToken)}`);
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Reset link is invalid or expired.');
    return data;
  };

  // Change Password — for logged-in users
  const changePassword = async (currentPassword, newPassword) => {
    if (!token) throw new Error('Not authenticated');
    const res = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ currentPassword, newPassword })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Failed to change password.');
    const targetEmail = (user?.email || '').trim().toLowerCase();
    if (data.vaultToken && targetEmail) {
      localStorage.setItem('auratrade_vault_' + targetEmail, data.vaultToken);
    }
    if (data.token && user) {
      applyAuthSession(user, data.token);
    }
    return data;
  };

  // Delete Account — GDPR erasure, logs user out after deletion
  const deleteAccount = async (password, confirmPhrase) => {
    if (!token) throw new Error('Not authenticated');
    const res = await fetch('/api/auth/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ password, confirmPhrase })
    });
    const data = await res.json();
    if (!data.success) throw new Error(data.error || 'Account deletion failed.');
    // Clear session & notify App state
    clearAuthSession();
    try { window.dispatchEvent(new CustomEvent('auratrade_logout')); } catch (_) {}
    return data;
  };

  // OAuth 2.0 / Social Authentication (Google & Apple)
  const signInWithOAuth = async ({ provider = 'google', idToken, credential, identityToken, profile, email, name, avatar, sub } = {}) => {
    const res = await fetch('/api/auth/oauth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider,
        idToken,
        credential,
        identityToken,
        profile,
        email,
        name,
        avatar,
        sub
      })
    });
    const data = await res.json();
    if (!data.success) {
      throw new Error(data.error || `Failed to authenticate with ${provider}.`);
    }

    const cleanEmail = (data.user?.email || '').trim().toLowerCase();
    if (data.vaultToken && cleanEmail) {
      localStorage.setItem('auratrade_vault_' + cleanEmail, data.vaultToken);
    }

    // Save metadata locally for seamless serverless cold-start resilience
    try {
      if (cleanEmail && cleanEmail.includes('@')) {
        const savedAccounts = JSON.parse(localStorage.getItem('auratrade_local_accounts') || '{}');
        savedAccounts[cleanEmail] = {
          name: data.user?.name || cleanEmail.split('@')[0],
          phone: data.user?.phone || '',
          provider
        };
        localStorage.setItem('auratrade_local_accounts', JSON.stringify(savedAccounts));
      }
    } catch (e) {}

    applyAuthSession(data.user, data.token);
    return data.user;
  };

  // Direct login with OAuth Token received from official OAuth popup
  const loginWithOAuthToken = (userData, authToken, vaultToken = null) => {
    if (!userData || !authToken) return null;
    const cleanEmail = (userData.email || '').trim().toLowerCase();
    if (vaultToken && cleanEmail) {
      localStorage.setItem('auratrade_vault_' + cleanEmail, vaultToken);
    }
    // Save metadata locally for serverless cold-start resilience
    try {
      if (cleanEmail && cleanEmail.includes('@')) {
        const savedAccounts = JSON.parse(localStorage.getItem('auratrade_local_accounts') || '{}');
        savedAccounts[cleanEmail] = {
          name: userData.name || cleanEmail.split('@')[0],
          phone: userData.phone || '',
          provider: userData.authProvider || null
        };
        localStorage.setItem('auratrade_local_accounts', JSON.stringify(savedAccounts));
      }
    } catch (e) {}

    applyAuthSession(userData, authToken);
    return userData;
  };

  const signInWithGoogle = async (extraPayload = {}) => {
    return signInWithOAuth({ provider: 'google', ...extraPayload });
  };

  const signInWithApple = async (extraPayload = {}) => {
    return signInWithOAuth({ provider: 'apple', ...extraPayload });
  };

  const logout = () => {
    clearAuthSession();
    localStorage.setItem('auratrade_logged_out', 'true');
    window.dispatchEvent(new CustomEvent('auratrade_logout'));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        sendOtp,
        verifyOtp,
        verifyEmailOnly,
        login,
        verifyTwoFactorLogin,
        register,
        loginWithOAuthToken,
        signInWithOAuth,
        signInWithGoogle,
        signInWithApple,
        logout,
        updateToken,
        updateProfile,
        forgotPassword,
        resetPassword,
        verifyResetToken,
        changePassword,
        deleteAccount
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export { useAuth } from './useAuth';
