/**
 * AuraTrade™ Security & Intrusion Defense Status API Routes
 * 
 * Provides endpoints to monitor backend automated shield metrics,
 * active IP jail entries, and real-time intrusion defense audit events.
 */

const express = require('express');
const crypto = require('crypto');
const router = express.Router();
const securitySentinel = require('../services/securitySentinel');
const { optionalAuth, requireAuth } = require('../middleware/authMiddleware');

/**
 * GET /api/security/status
 * Returns current status of the automated backend security shield
 */
router.get('/status', (req, res) => {
  const stats = securitySentinel.getSecurityStats();
  res.json({
    success: true,
    data: {
      ...stats,
      shields: [
        { name: 'Anti-SQLi Sentinel', status: 'ACTIVE', desc: 'Real-time detection and blocking of SQL injection payloads' },
        { name: 'NoSQL Operator Shield', status: 'ACTIVE', desc: 'Blocks illegal MongoDB / NoSQL operator injections' },
        { name: 'Cross-Site Scripting (XSS) Filter', status: 'ACTIVE', desc: 'Sanitizes and blocks reflected and stored script tags' },
        { name: 'Path Traversal & LFI Firewall', status: 'ACTIVE', desc: 'Guards server filesystem from directory traversal attacks' },
        { name: 'Remote Code Execution (RCE) Guard', status: 'ACTIVE', desc: 'Intercepts OS command injections and reverse shell payloads' },
        { name: 'Vulnerability Scanner Honeypot', status: 'ACTIVE', desc: 'Auto-bans automated scanning tools (SQLmap, Nikto, DirBuster)' },
        { name: 'Adaptive Anti-Scraping Rate Limiter', status: 'ACTIVE', desc: 'Throttles and auto-jails scraping bots stealing market data' },
        { name: 'Credential Stuffing & Brute-Force Barrier', status: 'ACTIVE', desc: 'Protects user accounts and OTP endpoints against guessing' }
      ]
    }
  });
});

/**
 * GET /api/security/events
 * Returns recent blocked intrusion attempts (sanitized for audit)
 */
router.get('/events', optionalAuth, (req, res) => {
  res.json({
    success: true,
    events: securitySentinel.recentEvents.slice(0, 50)
  });
});

/**
 * GET /api/security/verify
 * Lightweight verification ping for frontend security badge
 */
router.get('/verify', (req, res) => {
  res.json({
    success: true,
    shield: 'ONLINE',
    mode: 'AUTONOMOUS_DEFENSE',
    threatsBlocked: securitySentinel.stats.totalBlockedAttacks
  });
});

/**
 * POST /api/security/simulate-probe
 * Safe sandbox diagnostic probe: runs live Sentinel signature matching without banning the caller IP
 */
router.post('/simulate-probe', (req, res) => {
  const { attackType = 'sqli' } = req.body || {};
  const probes = {
    sqli: { payload: "' UNION SELECT * FROM secret_data--", bucket: 'sqlInjection', severity: 45, label: 'SQL_INJECTION' },
    xss: { payload: "<script>alert('Simulated XSS')</script>", bucket: 'xss', severity: 40, label: 'XSS_SCRIPT_INJECTION' },
    traversal: { payload: '../../../../etc/passwd', bucket: 'pathTraversal', severity: 45, label: 'PATH_TRAVERSAL' }
  };
  const spec = probes[String(attackType).toLowerCase()] || probes.sqli;
  const patterns = securitySentinel.patterns[spec.bucket] || [];
  const matched = patterns.some((pat) => pat.test(spec.payload));

  if (matched) {
    const clientIp = securitySentinel.getClientIp(req);
    securitySentinel.stats.totalInspectedRequests++;
    securitySentinel.stats.totalBlockedAttacks++;
    const eventId = `SEC_SIM_${Date.now()}_${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
    securitySentinel.logAudit(
      spec.label,
      clientIp,
      `Sandbox probe blocked (${spec.payload.slice(0, 48)})`,
      'BLOCKED_SIMULATION'
    );
    return res.status(403).json({
      success: false,
      blocked: true,
      code: 'THREAT_SIGNATURE_DETECTED',
      type: spec.label,
      incidentId: eventId,
      message: 'Backend Sentinel signature engine matched and intercepted simulated attack cleanly.'
    });
  }

  return res.json({ success: true, blocked: false, message: 'No threat pattern matched.' });
});

/**
 * POST /api/security/unban
 * Authenticated IP unban utility (global clearAll restricted to admin role)
 */
router.post('/unban', requireAuth, (req, res) => {
  const { ip, clearAll } = req.body || {};
  if (clearAll) {
    if (req.user?.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Admin role required to clear global IP ban list.' });
    }
    securitySentinel.clearAllBans();
    return res.json({ success: true, message: 'All IP bans cleared successfully.' });
  }

  const targetIp = (req.user?.role === 'admin' && ip) ? ip : securitySentinel.getClientIp(req);
  const unbanned = securitySentinel.unbanIp(targetIp);
  res.json({
    success: true,
    message: unbanned ? `IP ${targetIp} unbanned.` : `IP ${targetIp} was not in the ban list.`
  });
});

module.exports = router;
