const crypto = require('crypto');

// RFC-4648 Base32 alphabet for RFC-6238 TOTP (compatible with Google Authenticator, Authy, 1Password, Apple Passwords)
const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buffer) {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

function base32Decode(str) {
  const clean = String(str || '').toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0;
  let value = 0;
  const out = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateBase32Secret(byteLength = 20) {
  return base32Encode(crypto.randomBytes(byteLength));
}

function generateTotp(secret, { timeMs = Date.now(), stepSec = 30, digits = 6, counterOffset = 0 } = {}) {
  const key = base32Decode(secret);
  if (!key.length) return '';
  const counter = Math.floor(timeMs / 1000 / stepSec) + counterOffset;
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(counter / 0x100000000);
  const low = counter >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  const otp = binary % Math.pow(10, digits);
  return String(otp).padStart(digits, '0');
}

function verifyTotp(secret, inputCode, { timeMs = Date.now(), stepSec = 30, digits = 6, window = 1 } = {}) {
  const cleanCode = String(inputCode || '').replace(/\s+/g, '');
  if (!/^\d{6}$/.test(cleanCode) || !secret) return false;
  const inputBuf = Buffer.from(cleanCode, 'utf8');
  for (let offset = -window; offset <= window; offset++) {
    const expected = generateTotp(secret, { timeMs, stepSec, digits, counterOffset: offset });
    if (expected.length === cleanCode.length) {
      const expectedBuf = Buffer.from(expected, 'utf8');
      if (crypto.timingSafeEqual(inputBuf, expectedBuf)) {
        return true;
      }
    }
  }
  return false;
}

function buildOtpAuthUri({ secret, accountName, issuer = 'AuraTrade' }) {
  const label = encodeURIComponent(`${issuer}:${accountName || 'trader'}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30'
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

function buildQrImageUrl(otpauthUri) {
  return `https://api.qrserver.com/v1/create-qr-code/?size=200x200&ecc=M&data=${encodeURIComponent(otpauthUri)}`;
}

module.exports = {
  generateBase32Secret,
  generateTotp,
  verifyTotp,
  buildOtpAuthUri,
  buildQrImageUrl
};
