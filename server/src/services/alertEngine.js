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
    // Per-user debounce map for serverless lazy market evaluation (userId -> lastEvalMs)
    this.lastUserEvalAt = new Map();
  }

  setSocketServer(io) {
    this.io = io;
  }

  async evaluateTick(quote) {
    const { symbol, price, changePercent } = quote;
    const lastPrice = this.lastObservedPrices.get(symbol) || price;
    this.lastObservedPrices.set(symbol, price);

    let filledOrdersCount = 0;
    let triggeredAlertsCount = 0;

    // 1. Evaluate pending Limit / Stop-Loss / Take-Profit / Trailing-Stop Paper Trading Orders
    try {
      const filledOrders = await store.evaluatePendingOrdersForTick(symbol, price, quote.currency);
      filledOrdersCount = filledOrders.length;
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

    if (symbolAlerts.length === 0) {
      return { filledOrdersCount, triggeredAlertsCount };
    }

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
      } else if (alert.condition === 'RSI_ABOVE' || alert.condition === 'RSI_BELOW') {
        const estRsi = typeof quote.rsi === 'number'
          ? quote.rsi
          : Math.max(12, Math.min(88, 50 + (Number(changePercent) || 0) * 6.5));
        if (alert.condition === 'RSI_ABOVE' && estRsi >= alert.targetPrice) {
          triggered = true;
          reason = `${symbol} RSI(14) entered overbought zone (${estRsi.toFixed(1)} ≥ ${alert.targetPrice})`;
        } else if (alert.condition === 'RSI_BELOW' && estRsi <= alert.targetPrice) {
          triggered = true;
          reason = `${symbol} RSI(14) entered oversold zone (${estRsi.toFixed(1)} ≤ ${alert.targetPrice})`;
        }
      } else if (alert.condition === 'VOLUME_SPIKE') {
        const curVol = Number(quote.volume) || 0;
        const avgVol = Number(quote.avgVolume) || Math.max(1, curVol * 0.72);
        const volRatio = avgVol > 0 ? (curVol / avgVol) : 1;
        if (curVol > 0 && volRatio >= Number(alert.targetPrice || 2)) {
          triggered = true;
          reason = `${symbol} triggered a ${volRatio.toFixed(1)}x volume surge above baseline`;
        }
      }

      if (triggered) {
        triggeredAlertsCount += 1;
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

    return { filledOrdersCount, triggeredAlertsCount };
  }

  /**
   * 24/7 Serverless Cron & Per-User Lazy Market Evaluator
   * Evaluates all ACTIVE price/RSI/volume alerts and PENDING limit/SL/TP/trailing orders
   * against fresh live quotes even when no WebSocket client or long-running poller is active.
   */
  async evaluateAllMarkets({ maxSymbols = 40, userId = null, refreshFromDb = true, minIntervalMs = 0 } = {}) {
    const startedAt = Date.now();
    if (userId && minIntervalMs > 0) {
      const lastAt = this.lastUserEvalAt.get(userId) || 0;
      if (startedAt - lastAt < minIntervalMs) {
        return { skipped: true, evaluatedSymbols: 0, filledOrdersCount: 0, triggeredAlertsCount: 0, durationMs: 0 };
      }
      this.lastUserEvalAt.set(userId, startedAt);
    }

    await store.ensureMongoReady();

    const [activeAlerts, pendingSymbols] = await Promise.all([
      userId
        ? store.getAlerts(userId).then((list) => list.filter((a) => a.status === 'ACTIVE'))
        : store.getAllActiveAlerts({ refreshFromDb }),
      store.getPendingOrderSymbols({ userId, refreshFromDb })
    ]);

    const symbolSet = new Set();
    for (const a of activeAlerts) {
      if (a && a.symbol) symbolSet.add(String(a.symbol).toUpperCase().trim());
    }
    for (const sym of pendingSymbols) {
      if (sym) symbolSet.add(sym);
    }

    const symbols = Array.from(symbolSet).slice(0, Math.max(1, Math.min(Number(maxSymbols) || 40, 100)));
    if (symbols.length === 0) {
      return {
        skipped: false,
        evaluatedSymbols: 0,
        symbols: [],
        filledOrdersCount: 0,
        triggeredAlertsCount: 0,
        durationMs: Date.now() - startedAt,
        timestamp: new Date().toISOString()
      };
    }

    // Lazy require to avoid circular import at module bootstrap
    const marketDataService = require('./marketDataService');
    let filledOrdersCount = 0;
    let triggeredAlertsCount = 0;

    // Fetch live quotes in chunks of 25 using bounded-concurrency batch helper
    for (let i = 0; i < symbols.length; i += 25) {
      const chunk = symbols.slice(i, i + 25);
      const quoteMap = await marketDataService.getBatchLiveQuotes(chunk);
      for (const sym of chunk) {
        const quote = quoteMap[sym];
        if (!quote || !(Number(quote.price) > 0)) continue;
        const res = await this.evaluateTick(quote);
        if (res) {
          filledOrdersCount += res.filledOrdersCount || 0;
          triggeredAlertsCount += res.triggeredAlertsCount || 0;
        }
      }
    }

    return {
      skipped: false,
      evaluatedSymbols: symbols.length,
      symbols,
      filledOrdersCount,
      triggeredAlertsCount,
      durationMs: Date.now() - startedAt,
      timestamp: new Date().toISOString()
    };
  }
}

module.exports = new AlertEngine();
