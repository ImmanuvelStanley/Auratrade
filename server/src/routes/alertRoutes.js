const express = require('express');
const router = express.Router();
const store = require('../models/store');
const cacheService = require('../services/cacheService');
const alertEngine = require('../services/alertEngine');
const marketNotificationService = require('../services/marketNotificationService');
const { requireAuth, optionalAuth } = require('../middleware/authMiddleware');

// Get all alerts for current user (supports guest/demo)
router.get('/', optionalAuth, async (req, res) => {
  try {
    if (!req.user) {
      return res.json({ success: true, alerts: [] });
    }
    const userId = req.user.id;
    let alerts = await store.getAlerts(userId);
    // Serverless lazy evaluation: if user has ACTIVE alerts, evaluate against live prices (debounced 20s)
    if (Array.isArray(alerts) && alerts.some((a) => a.status === 'ACTIVE')) {
      try {
        await Promise.race([
          alertEngine.evaluateAllMarkets({ userId, maxSymbols: 15, refreshFromDb: false, minIntervalMs: 20000 }),
          new Promise((resolve) => setTimeout(resolve, 2500))
        ]);
        alerts = await store.getAlerts(userId);
      } catch (_) {}
    }
    res.json({ success: true, alerts });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Create new price alert
router.post('/', requireAuth, async (req, res) => {
  try {
    const userId = req.user.id;
    const { symbol, targetPrice, condition, cooldownMinutes, webhookUrl, notifyEmail } = req.body;
    if (!symbol || targetPrice === undefined) {
      return res.status(400).json({ success: false, error: 'Symbol and target price are required.' });
    }

    let safeWebhookUrl = '';
    if (webhookUrl && String(webhookUrl).trim()) {
      const candidate = String(webhookUrl).trim();
      if (!/^https?:\/\//i.test(candidate)) {
        return res.status(400).json({ success: false, error: 'Webhook URL must begin with http:// or https://' });
      }
      safeWebhookUrl = candidate;
    }

    const allowedConditions = ['ABOVE', 'BELOW', 'PCT_CHANGE', 'RSI_ABOVE', 'RSI_BELOW', 'VOLUME_SPIKE'];
    const safeCondition = allowedConditions.includes(String(condition || '').toUpperCase())
      ? String(condition).toUpperCase()
      : 'ABOVE';

    const userRecord = await store.findUserById(userId);
    const sym = symbol.toUpperCase().trim();
    const alert = await store.createAlert(userId, {
      symbol: sym,
      targetPrice: parseFloat(targetPrice),
      condition: safeCondition,
      cooldownMinutes: cooldownMinutes || 30,
      webhookUrl: safeWebhookUrl,
      notifyEmail: Boolean(notifyEmail),
      userEmail: userRecord?.email || req.user.email || ''
    });

    // Make sure poller watches this symbol
    await cacheService.sadd('active_symbols', sym);

    res.status(201).json({ success: true, alert });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- Notification Routes (Must be before /:id routes) ---
// Get live market + related notifications alongside user's triggered alerts & orders
router.get('/notifications', optionalAuth, async (req, res) => {
  try {
    const includeMarket = req.query.includeMarket !== '0';
    const rawFocus = typeof req.query.focus === 'string' ? req.query.focus.split(',') : [];
    const focusSet = new Set(rawFocus.map((s) => String(s || '').trim().toUpperCase()).filter(Boolean));

    let personalNotifs = [];
    if (req.user) {
      const userId = req.user.id;
      const [savedNotifs, portfolio, watchlist] = await Promise.all([
        store.getNotifications(userId),
        store.getPortfolio(userId).catch(() => null),
        store.getWatchlist(userId).catch(() => [])
      ]);

      personalNotifs = (savedNotifs || []).map((n) => ({
        ...n,
        kind: n.kind || (n.orderId ? 'order' : 'alert'),
        category: n.category || (n.orderId ? 'ORDER' : 'TRIGGERED')
      }));

      (portfolio?.holdings || []).forEach((h) => h?.symbol && focusSet.add(h.symbol.toUpperCase()));
      (watchlist || []).forEach((sym) => sym && focusSet.add(String(sym).toUpperCase()));
    }

    const marketNotifs = includeMarket
      ? await marketNotificationService.getLiveMarketNotifications(Array.from(focusSet))
      : [];

    const combined = [...personalNotifs, ...marketNotifs].slice(0, 25);
    res.json({ success: true, notifications: combined });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Explicit endpoint for live market pulse, movers, & financial headlines
router.get('/market-feed', async (req, res) => {
  try {
    const rawFocus = typeof req.query.focus === 'string' ? req.query.focus.split(',') : [];
    const notifications = await marketNotificationService.getLiveMarketNotifications(rawFocus);
    res.json({ success: true, notifications });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Mark all notifications as read
router.post('/notifications/read', requireAuth, async (req, res) => {
  try {
    const updated = await store.markNotificationsAsRead(req.user.id);
    res.json({ success: true, notifications: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Clear all notifications for user
router.delete('/notifications', requireAuth, async (req, res) => {
  try {
    await store.clearNotifications(req.user.id);
    res.json({ success: true, message: 'All notifications cleared.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delete specific notification by ID
router.delete('/notifications/:id', requireAuth, async (req, res) => {
  try {
    const updated = await store.deleteNotification(req.user.id, req.params.id);
    res.json({ success: true, notifications: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// --- Parameterized Alert Routes ---
// Delete alert
router.delete('/:id', requireAuth, async (req, res) => {
  try {
    const deleted = await store.deleteAlert(req.params.id, req.user.id);
    if (!deleted) {
      return res.status(404).json({ success: false, error: 'Alert not found or unauthorized.' });
    }
    res.json({ success: true, message: 'Alert deleted successfully.' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Mark an alert as triggered (without disabling or clearing lastTriggeredAt)
router.patch('/:id/trigger', requireAuth, async (req, res) => {
  try {
    const alerts = await store.getAlerts(req.user.id);
    const alert = alerts.find(a => a.id === req.params.id);
    if (!alert) {
      return res.status(404).json({ success: false, error: 'Alert not found.' });
    }

    const updated = await store.updateAlert(alert.id, {
      status: 'TRIGGERED',
      lastTriggeredAt: new Date().toISOString()
    });

    res.json({ success: true, alert: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Update an existing alert (targetPrice, condition, cooldownMinutes, notifyEmail, webhookUrl, status)
router.patch('/:id', requireAuth, async (req, res) => {
  try {
    const alerts = await store.getAlerts(req.user.id);
    const alert = alerts.find(a => a.id === req.params.id);
    if (!alert) {
      return res.status(404).json({ success: false, error: 'Alert not found or unauthorized.' });
    }
    const allowedConditions = ['ABOVE', 'BELOW', 'PCT_CHANGE', 'RSI_ABOVE', 'RSI_BELOW', 'VOLUME_SPIKE'];
    const updates = {};

    const nextCondition = req.body.condition && allowedConditions.includes(String(req.body.condition).toUpperCase())
      ? String(req.body.condition).toUpperCase()
      : alert.condition;

    if (req.body.condition !== undefined) {
      if (!allowedConditions.includes(String(req.body.condition).toUpperCase())) {
        return res.status(400).json({ success: false, error: `Unsupported alert condition "${req.body.condition}".` });
      }
      updates.condition = nextCondition;
    }

    if (req.body.targetPrice !== undefined) {
      const parsedTarget = parseFloat(req.body.targetPrice);
      if (!Number.isFinite(parsedTarget) || parsedTarget <= 0) {
        return res.status(400).json({ success: false, error: 'Alert threshold must be a positive number.' });
      }
      if ((nextCondition === 'RSI_ABOVE' || nextCondition === 'RSI_BELOW') && (parsedTarget < 1 || parsedTarget > 99)) {
        return res.status(400).json({ success: false, error: 'RSI threshold must be between 1 and 99.' });
      }
      if (nextCondition === 'VOLUME_SPIKE' && (parsedTarget < 1.05 || parsedTarget > 100)) {
        return res.status(400).json({ success: false, error: 'Volume spike multiplier must be between 1.05x and 100x.' });
      }
      updates.targetPrice = parsedTarget;
    }

    if (req.body.cooldownMinutes !== undefined && Number.isFinite(parseInt(req.body.cooldownMinutes, 10))) {
      updates.cooldownMinutes = Math.max(1, parseInt(req.body.cooldownMinutes, 10));
    }
    if (req.body.notifyEmail !== undefined) {
      updates.notifyEmail = Boolean(req.body.notifyEmail);
    }
    if (req.body.webhookUrl !== undefined) {
      const candidate = String(req.body.webhookUrl || '').trim();
      if (candidate && !/^https?:\/\//i.test(candidate)) {
        return res.status(400).json({ success: false, error: 'Webhook URL must begin with http:// or https://' });
      }
      updates.webhookUrl = candidate;
    }
    if (req.body.status && ['ACTIVE', 'DISABLED'].includes(String(req.body.status).toUpperCase())) {
      updates.status = String(req.body.status).toUpperCase();
      if (updates.status === 'ACTIVE') updates.lastTriggeredAt = null;
    }
    const updated = await store.updateAlert(alert.id, updates);
    res.json({ success: true, alert: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Toggle alert active/disabled or re-arm triggered alert
router.patch('/:id/toggle', requireAuth, async (req, res) => {
  try {
    const alerts = await store.getAlerts(req.user.id);
    const alert = alerts.find(a => a.id === req.params.id);
    if (!alert) {
      return res.status(404).json({ success: false, error: 'Alert not found.' });
    }

    const nextStatus = alert.status === 'ACTIVE' ? 'DISABLED' : 'ACTIVE';
    const updated = await store.updateAlert(alert.id, {
      status: nextStatus,
      lastTriggeredAt: null // reset trigger timestamp on manual toggle/re-arm
    });

    res.json({ success: true, alert: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Delivery channel readiness (Email SMTP, SMS Twilio/Fast2SMS, Gemini AI) — no secrets exposed
router.get('/channels-status', (_req, res) => {
  const smtpConfigured = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS && !String(process.env.SMTP_USER).includes('your_gmail'));
  const twilioConfigured = Boolean(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN && !String(process.env.TWILIO_ACCOUNT_SID).includes('xxxx'));
  const fast2SmsConfigured = Boolean(process.env.FAST2SMS_API_KEY && !String(process.env.FAST2SMS_API_KEY).includes('your_fast2sms'));
  const geminiConfigured = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 10);

  res.json({
    success: true,
    channels: {
      email: { configured: smtpConfigured, provider: smtpConfigured ? (process.env.SMTP_HOST || 'smtp') : null },
      sms: {
        configured: twilioConfigured || fast2SmsConfigured,
        provider: twilioConfigured ? 'twilio' : fast2SmsConfigured ? 'fast2sms' : null
      },
      ai: { configured: geminiConfigured, provider: geminiConfigured ? 'gemini' : 'local-quant' }
    }
  });
});

// Send an authenticated test notification to verify live alert delivery
router.post('/test-notification', requireAuth, async (req, res) => {
  try {
    const channel = String(req.body?.channel || 'in-app').toLowerCase();
    const user = await store.findUserById(req.user.id);
    if (!user) return res.status(404).json({ success: false, error: 'Account not found.' });

    const smtpConfigured = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS && !String(process.env.SMTP_USER).includes('your_gmail'));
    if (channel === 'email' && !smtpConfigured) {
      return res.status(503).json({
        success: false,
        error: 'Email delivery is not configured on this server (SMTP_USER / SMTP_PASS missing).'
      });
    }

    const title = 'Test Alert Delivery Confirmed';
    const message = `AuraTrade test alert verified via ${channel.toUpperCase()} channel at ${new Date().toLocaleTimeString()}.`;
    let delivery = { delivered: true, method: 'in-app' };
    if (channel === 'email' && user.email) {
      const notificationService = require('../services/notificationService');
      delivery = await notificationService.sendAlertEmail(user.email, title, message);
    }

    const notif = await store.addNotification(user.id, {
      type: 'ALERT',
      title,
      message
    });
    res.json({ success: true, channel, delivery, notification: notif });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
