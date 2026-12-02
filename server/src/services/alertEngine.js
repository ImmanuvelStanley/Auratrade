const store = require('../models/store');
const cacheService = require('./cacheService');
const marketNotificationService = require('./marketNotificationService');
const notificationService = require('./notificationService');

function getAlertCurrencySymbol(quote = {}) {
  const curr = String(quote.currency || '').toUpperCase();
  const sym = String(quote.symbol || '').toUpperCase();
  if (curr === 'INR' || sym.endsWith('.NS') || sym.endsWith('.BO') || sym.endsWith('.MCX')) return '₹';
  if (curr === 'GBP' || sym.endsWith('.L')) return '£';
  if (curr === 'EUR' || sym.endsWith('.DE') || sym.endsWith('.PA')) return '€';
  if (curr === 'JPY' || sym.endsWith('.T')) return '¥';
  if (curr === 'HKD' || sym.endsWith('.HK')) return 'HK$';
  return '$';
}

class AlertEngine {
  constructor() {
    this.io = null;
    // Map to keep track of last observed state for crossing detection (symbol -> lastPrice)
    this.lastObservedPrices = new Map();
  }

  setSocketServer(io) {
    this.io = io;
  }

  async evaluateTick(quote) {
    const { symbol, price, changePercent } = quote;
    const lastPrice = this.lastObservedPrices.get(symbol) || price;
    this.lastObservedPrices.set(symbol, price);

    // 1. Evaluate pending Limit / Stop-Loss / Take-Profit Paper Trading Orders
    try {
      const filledOrders = await store.evaluatePendingOrdersForTick(symbol, price);
      if (filledOrders.length > 0 && this.io) {
        for (const item of filledOrders) {
          this.io.to(`user:${item.userId}`).emit('alert-triggered', item.notification);
        }
      }
    } catch (err) {
      console.error('[AlertEngine] Pending order evaluation error:', err.message);
    }

    // 1b. Emit live market surge / webhook move notifications to connected clients
    try {
      const mktNotif = marketNotificationService.detectLiveSurgeNotification(quote, lastPrice);
      if (mktNotif && this.io) {
        this.io.emit('market-notification', mktNotif);
      }
    } catch (_) {}

    const activeAlerts = await store.getAllActiveAlerts();
    const symbolAlerts = activeAlerts.filter(a => a.symbol === symbol);

    if (symbolAlerts.length === 0) return;

    const now = Date.now();

    for (const alert of symbolAlerts) {
      // Check cooldown if it was triggered previously
      if (alert.lastTriggeredAt) {
        const elapsedMinutes = (now - new Date(alert.lastTriggeredAt).getTime()) / (60 * 1000);
        if (elapsedMinutes < (alert.cooldownMinutes || 30)) {
          // Still in cooldown period, suppress spam
          continue;
        }
      }

      const currSym = getAlertCurrencySymbol(quote);
      let triggered = false;
      let reason = '';

      if (alert.condition === 'ABOVE') {
        if (price >= alert.targetPrice) {
          // Check if crossed above or first check
          triggered = true;
          reason = `${symbol} surged above target ${currSym}${alert.targetPrice.toFixed(2)} (Current: ${currSym}${price.toFixed(2)})`;
        }
      } else if (alert.condition === 'BELOW') {
        if (price <= alert.targetPrice) {
          triggered = true;
          reason = `${symbol} dropped below target ${currSym}${alert.targetPrice.toFixed(2)} (Current: ${currSym}${price.toFixed(2)})`;
        }
      } else if (alert.condition === 'PCT_CHANGE') {
        if (Math.abs(changePercent) >= Math.abs(alert.targetPrice)) {
          triggered = true;
          reason = `${symbol} experienced a ${changePercent >= 0 ? '+' : ''}${changePercent.toFixed(2)}% intraday move`;
        }
      }

      if (triggered) {
        // Mark alert as triggered
        await store.updateAlert(alert.id, {
          status: 'TRIGGERED',
          lastTriggeredAt: new Date().toISOString()
        });

        // Record persistent notification
        const notification = await store.addNotification(alert.userId, {
          alertId: alert.id,
          symbol,
          title: `Price Alert: ${symbol}`,
          message: reason,
          price,
          targetPrice: alert.targetPrice,
          condition: alert.condition
        });

        console.log(`[AlertEngine] 🔔 Alert breached for user ${alert.userId}: ${reason}`);

        // Broadcast directly to user's private socket room
        if (this.io) {
          this.io.to(`user:${alert.userId}`).emit('alert-triggered', notification);
        }

        // Also publish on Redis Pub/Sub for multi-node deployments
        cacheService.publish('stock:alert_triggered', {
          userId: alert.userId,
          notification
        });

        // Dispatch optional outbound email and/or webhook delivery without blocking tick loop
        if (alert.notifyEmail) {
          const recipientEmail = alert.userEmail || (await store.findUserById(alert.userId))?.email;
          if (recipientEmail) {
            notificationService
              .sendAlertEmail(recipientEmail, symbol, notification.title, reason)
              .catch(() => {});
          }
        }
        if (alert.webhookUrl) {
          notificationService
            .dispatchAlertWebhook(alert.webhookUrl, {
              event: 'auratrade.alert.triggered',
              alertId: alert.id,
              symbol,
              condition: alert.condition,
              targetPrice: alert.targetPrice,
              currentPrice: price,
              message: reason,
              triggeredAt: new Date().toISOString()
            })
            .catch(() => {});
        }
      }
    }
  }
}

module.exports = new AlertEngine();
