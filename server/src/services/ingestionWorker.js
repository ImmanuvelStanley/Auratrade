const config = require('../config');
const cacheService = require('./cacheService');
const marketDataService = require('./marketDataService');
const alertEngine = require('./alertEngine');
const store = require('../models/store');

class IngestionWorker {
  constructor() {
    this.timer = null;
    this.io = null;
    this.isRunning = false;
    this.lastCycleAt = null;
    this.lastSuccessAt = null;
    this.lastRealSuccessAt = null;
    this.lastCycleSymbols = 0;
    this.lastCycleFailures = 0;
    this.lastSources = {};
  }

  getHealth() {
    const now = Date.now();
    return {
      running: this.isRunning,
      intervalMs: config.pollIntervalMs,
      lastCycleAt: this.lastCycleAt ? new Date(this.lastCycleAt).toISOString() : null,
      lastSuccessAt: this.lastSuccessAt ? new Date(this.lastSuccessAt).toISOString() : null,
      secondsSinceLastTick: this.lastSuccessAt ? Math.round((now - this.lastSuccessAt) / 1000) : null,
      lastRealTickAt: this.lastRealSuccessAt ? new Date(this.lastRealSuccessAt).toISOString() : null,
      secondsSinceLastRealTick: this.lastRealSuccessAt ? Math.round((now - this.lastRealSuccessAt) / 1000) : null,
      lastCycleSymbols: this.lastCycleSymbols,
      lastCycleFailures: this.lastCycleFailures,
      sources: this.lastSources
    };
  }

  setSocketServer(io) {
    this.io = io;
  }

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    console.log(`[IngestionWorker] Started shared price poller (Interval: ${config.pollIntervalMs}ms, Cache TTL: ${config.cacheTtlSec}s).`);

    // Ensure default active symbols are present in Redis
    await cacheService.sadd('active_symbols', ...config.defaultSymbols);

    // Main tick loop
    this.timer = setInterval(() => this.pollCycle(), config.pollIntervalMs);
    // Run first cycle immediately
    this.pollCycle();
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.isRunning = false;
    console.log('[IngestionWorker] Stopped shared poller.');
  }

  async pollCycle() {
    try {
      // 1. Gather all symbols that need polling:
      // Active client rooms + symbols from active user alerts
      const activeSymbols = new Set(await cacheService.smembers('active_symbols'));

      const activeAlerts = await store.getAllActiveAlerts();
      activeAlerts.forEach(a => activeSymbols.add(a.symbol));

      // If empty, fallback to default symbols
      if (activeSymbols.size === 0) {
        config.defaultSymbols.forEach(s => activeSymbols.add(s));
      }

      // 2. Poll symbols in parallel with cache shielding
      const symbolList = Array.from(activeSymbols);
      let failures = 0;
      const sources = {};

      for (const symbol of symbolList) {
        try {
          const cacheKey = `price:${symbol}`;
          // Generate fresh real-time quote on each cycle for continuous streaming
          const quote = await marketDataService.getQuote(symbol);
          const src = (quote && (quote.source || quote.dataSource)) || 'unknown';
          sources[src] = (sources[src] || 0) + 1;
          this.lastSuccessAt = Date.now();
          if (!quote?.isSimulated && src !== 'MarketEngine') {
            this.lastRealSuccessAt = this.lastSuccessAt;
          }
          await cacheService.set(cacheKey, JSON.stringify(quote), 'EX', config.cacheTtlSec);

          // 3. Emit price update to Socket.io room for that symbol
          if (this.io) {
            this.io.to(symbol).emit('price-update', quote);
          }

          // 4. Publish to pub/sub channel for cross-node multi-instance broadcast
          await cacheService.publish('stock:price_updates', quote);

          // 5. Evaluate tick in Alert Engine
          await alertEngine.evaluateTick(quote);
        } catch (err) {
          failures += 1;
          console.error(`[IngestionWorker] Failed poll for ${symbol}:`, err.message);
        }
      }
      this.lastCycleAt = Date.now();
      this.lastCycleSymbols = symbolList.length;
      this.lastCycleFailures = failures;
      this.lastSources = sources;
    } catch (err) {
      console.error('[IngestionWorker] Error in poll cycle:', err.message);
    }
  }
}

module.exports = new IngestionWorker();
