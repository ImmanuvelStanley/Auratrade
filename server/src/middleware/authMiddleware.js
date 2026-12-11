const jwt = require('jsonwebtoken');
const config = require('../config');
const store = require('../models/store');

async function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, error: 'Authentication required. No token provided.' });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    if (decoded.userId && store.isUserDeleted && store.isUserDeleted(decoded.userId)) {
      return res.status(401).json({ success: false, error: 'This account has been permanently deleted.' });
    }
    let user = await store.findUserById(decoded.userId);
    if (!user && decoded.userId) {
      user = await store.rehydrateUserFromToken(decoded);
    }
    if (!user) {
      return res.status(401).json({ success: false, error: 'User account not found or token expired.' });
    }
    const currentTokenVersion = Number(user.tokenVersion || 1);
    const jwtTokenVersion = Number(decoded.tokenVersion || 1);
    if (jwtTokenVersion < currentTokenVersion) {
      return res.status(401).json({ success: false, error: 'Session has been revoked. Please sign in again.' });
    }
    req.user = { id: user.id, email: user.email, name: user.name, role: user.role || 'user', tokenVersion: currentTokenVersion };
    next();
  } catch (err) {
    return res.status(401).json({ success: false, error: 'Invalid or expired authentication token.' });
  }
}

function isUserAdmin(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  const email = String(user.email || '').trim().toLowerCase();
  return Boolean(email && Array.isArray(config.adminEmails) && config.adminEmails.includes(email));
}

/**
 * Protects shared infrastructure endpoints in public production deployments.
 * Allows all authenticated users in local dev/test unless ADMIN_EMAILS is configured.
 */
function requireAdminInProd(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ success: false, error: 'Authentication required.' });
  }
  const enforce = config.isProduction || (Array.isArray(config.adminEmails) && config.adminEmails.length > 0);
  if (enforce && !isUserAdmin(req.user)) {
    return res.status(403).json({
      success: false,
      error: 'Administrator privileges required to modify shared server market feed settings.'
    });
  }
  next();
}

async function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.split(' ')[1];
    try {
      const decoded = jwt.verify(token, config.jwtSecret);
      if (decoded.userId && store.isUserDeleted && store.isUserDeleted(decoded.userId)) {
        return next();
      }
      let user = await store.findUserById(decoded.userId);
      if (!user && decoded.userId) {
        user = await store.rehydrateUserFromToken(decoded);
      }
      if (user) {
        const currentTokenVersion = Number(user.tokenVersion || 1);
        const jwtTokenVersion = Number(decoded.tokenVersion || 1);
        if (jwtTokenVersion >= currentTokenVersion) {
          req.user = { id: user.id, email: user.email, name: user.name, role: user.role || 'user', tokenVersion: currentTokenVersion };
        }
      }
    } catch (err) {}
  }
  next();
}

module.exports = { requireAuth, optionalAuth, requireAdminInProd, isUserAdmin };
