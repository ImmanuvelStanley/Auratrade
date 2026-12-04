const crypto = require('crypto');
const axios = require('axios');
const jwt = require('jsonwebtoken');

let appleKeysCache = { keys: [], expiresAt: 0 };

async function getAppleJwks() {
  if (appleKeysCache.keys.length > 0 && Date.now() < appleKeysCache.expiresAt) {
    return appleKeysCache.keys;
  }
  const res = await axios.get('https://appleid.apple.com/auth/keys', { timeout: 5000 });
  const keys = Array.isArray(res.data?.keys) ? res.data.keys : [];
  if (keys.length > 0) {
    appleKeysCache = { keys, expiresAt: Date.now() + 60 * 60 * 1000 };
  }
  return keys;
}

/**
 * Verifies a Google ID Token cryptographically via Google's tokeninfo endpoint
 * and validates audience, issuer, and email_verified claim.
 */
async function verifyGoogleIdToken(idToken, expectedClientId) {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Missing Google ID token.');
  }
  const res = await axios.get('https://oauth2.googleapis.com/tokeninfo', {
    params: { id_token: idToken.trim() },
    timeout: 5000
  });
  const d = res.data;
  if (!d || !d.email) {
    throw new Error('Google ID token did not return a verified email.');
  }
  if (expectedClientId && d.aud !== expectedClientId) {
    throw new Error('Google ID token audience mismatch.');
  }
  if (d.iss && !['accounts.google.com', 'https://accounts.google.com'].includes(d.iss)) {
    throw new Error('Invalid Google ID token issuer.');
  }
  if (d.email_verified !== 'true' && d.email_verified !== true) {
    throw new Error('Google account email is not verified.');
  }
  const expSec = Number(d.exp);
  if (Number.isFinite(expSec) && expSec * 1000 < Date.now()) {
    throw new Error('Google ID token has expired.');
  }
  return {
    email: String(d.email).trim().toLowerCase(),
    name: d.name || '',
    sub: d.sub || '',
    avatar: d.picture || null,
    verified: true
  };
}

/**
 * Verifies an Apple Sign-In Identity Token cryptographically against Apple's JWKS keys.
 */
async function verifyAppleIdentityToken(identityToken, expectedClientId) {
  if (!identityToken || typeof identityToken !== 'string') {
    throw new Error('Missing Apple identity token.');
  }
  const decodedComplete = jwt.decode(identityToken, { complete: true });
  const kid = decodedComplete?.header?.kid;
  if (!kid) {
    throw new Error('Invalid Apple identity token header.');
  }
  const keys = await getAppleJwks();
  const jwk = keys.find((k) => k.kid === kid);
  if (!jwk) {
    throw new Error('Matching Apple public key not found.');
  }
  const publicKey = crypto.createPublicKey({ key: jwk, format: 'jwk' });
  const verified = jwt.verify(identityToken, publicKey, {
    algorithms: ['RS256'],
    issuer: 'https://appleid.apple.com',
    ...(expectedClientId ? { audience: expectedClientId } : {})
  });
  if (!verified?.email) {
    throw new Error('Apple identity token missing email claim.');
  }
  return {
    email: String(verified.email).trim().toLowerCase(),
    name: '',
    sub: verified.sub || '',
    avatar: null,
    verified: true
  };
}

module.exports = {
  verifyGoogleIdToken,
  verifyAppleIdentityToken
};
