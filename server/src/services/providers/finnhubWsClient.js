/**
 * Finnhub real-time trade WebSocket client.
 * Streams live US equity/crypto/FX trade ticks over wss://ws.finnhub.io when
 * FINNHUB_API_KEY is configured on an always-on server, avoiding polling lag.
 */
const MAX_SUBSCRIPTIONS = 45; // Finnhub free tier allows up to 50 concurrent symbols

function getWebSocketCtor() {
  if (typeof globalThis.WebSocket === 'function') return globalThis.WebSocket;
  try {
    const wsMod = require('ws');
    return wsMod.WebSocket || wsMod.default || wsMod;
  } catch {
    return null;
  }
}

class FinnhubWsClient {
  constructor() {
    this.ws = null;
    this.apiKey = '';
    this.onTick = null;
    this.subscribed = new Map(); // fhSymbol -> canonicalSymbol
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.connected = false;
    this.stopped = true;
    this.lastTickAt = null;
    this.ticksReceived = 0;
  }

  start({ apiKey, symbols = [], mapSymbol, onTick }) {
    const token = String(apiKey || '').trim();
    if (!token) return false;

    const WS = getWebSocketCtor();
    if (!WS) return false;

    this.stop();
    this.apiKey = token;
    this.onTick = onTick;
    this.stopped = false;
    this.reconnectAttempts = 0;
    this.subscribed.clear();

    for (const sym of symbols.slice(0, MAX_SUBSCRIPTIONS)) {
      const upper = String(sym).toUpperCase().trim();
      // Skip Indian/MCX symbols unsupported on Finnhub US trade WS
      if (upper.endsWith('.NS') || upper.endsWith('.BO') || upper.endsWith('.MCX') || upper === 'SGB_BENCHMARK') continue;
      const fhSym = mapSymbol ? mapSymbol(upper) : upper;
      this.subscribed.set(fhSym, upper);
    }

    this._connect(WS);
    return true;
  }

  _connect(WS) {
    if (this.stopped || !this.apiKey) return;
    try {
      const ws = new WS(`wss://ws.finnhub.io?token=${encodeURIComponent(this.apiKey)}`);
      this.ws = ws;

      ws.addEventListener('open', () => {
        this.connected = true;
        this.reconnectAttempts = 0;
        for (const fhSym of this.subscribed.keys()) {
          try {
            ws.send(JSON.stringify({ type: 'subscribe', symbol: fhSym }));
          } catch {}
        }
        console.log(`[FinnhubWS] Connected and subscribed to ${this.subscribed.size} live symbols.`);
      });

      ws.addEventListener('message', (ev) => {
        try {
          const payload = JSON.parse(typeof ev.data === 'string' ? ev.data : ev.data.toString());
          if (payload?.type !== 'trade' || !Array.isArray(payload.data)) return;
          for (const item of payload.data) {
            if (!item?.s || !(Number(item.p) > 0)) continue;
            const canonical = this.subscribed.get(item.s) || item.s;
            const ts = Number(item.t) || Date.now();
            this.lastTickAt = new Date(ts).toISOString();
            this.ticksReceived += 1;
            if (this.onTick) {
              this.onTick({
                symbol: canonical,
                price: Number(item.p),
                volume: item.v !== undefined ? Number(item.v) : undefined,
                timestamp: ts,
                asOf: this.lastTickAt,
                source: 'Finnhub-WS',
                isDelayed: false,
                delayMinutes: 0,
                isSimulated: false
              });
            }
          }
        } catch {}
      });

      ws.addEventListener('close', () => {
        this.connected = false;
        this._scheduleReconnect(WS);
      });

      ws.addEventListener('error', () => {
        this.connected = false;
      });
    } catch {
      this._scheduleReconnect(WS);
    }
  }

  _scheduleReconnect(WS) {
    if (this.stopped) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.reconnectAttempts += 1;
    const delayMs = Math.min(30000, 1500 * Math.pow(2, Math.min(this.reconnectAttempts, 5)));
    this.reconnectTimer = setTimeout(() => this._connect(WS), delayMs);
    if (typeof this.reconnectTimer.unref === 'function') {
      this.reconnectTimer.unref();
    }
  }

  subscribeSymbol(canonical, mapSymbol) {
    if (this.stopped || this.subscribed.size >= MAX_SUBSCRIPTIONS) return;
    const upper = String(canonical || '').toUpperCase().trim();
    if (!upper || upper.endsWith('.NS') || upper.endsWith('.BO') || upper.endsWith('.MCX')) return;
    const fhSym = mapSymbol ? mapSymbol(upper) : upper;
    if (this.subscribed.has(fhSym)) return;
    this.subscribed.set(fhSym, upper);
    if (this.connected && this.ws) {
      try {
        this.ws.send(JSON.stringify({ type: 'subscribe', symbol: fhSym }));
      } catch {}
    }
  }

  stop() {
    this.stopped = true;
    this.connected = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try { this.ws.close(); } catch {}
      this.ws = null;
    }
  }

  getStatus() {
    return {
      connected: this.connected,
      subscribedCount: this.subscribed.size,
      ticksReceived: this.ticksReceived,
      lastTickAt: this.lastTickAt
    };
  }
}

module.exports = new FinnhubWsClient();
