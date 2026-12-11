/**
 * Per-provider sliding-window rate-limit budget + circuit breaker.
 * Protects upstream API quotas and hands off cleanly to fallback providers
 * when an upstream service is rate-limited or degraded.
 */
class ProviderGuard {
  constructor(limits = {}) {
    this.limits = {
      finnhub: { maxPerMin: 55, failureThreshold: 5, cooldownMs: 60000 },
      twelvedata: { maxPerMin: 7, failureThreshold: 4, cooldownMs: 60000 },
      alphavantage: { maxPerMin: 4, failureThreshold: 3, cooldownMs: 90000 },
      yahoo: { maxPerMin: 60, failureThreshold: 6, cooldownMs: 45000 },
      ...limits
    };
    this.state = new Map();
  }

  _get(provider) {
    if (!this.state.has(provider)) {
      this.state.set(provider, {
        timestamps: [],
        consecutiveFailures: 0,
        circuitOpenUntil: 0,
        lastError: null
      });
    }
    return this.state.get(provider);
  }

  canCall(provider) {
    const cfg = this.limits[provider] || { maxPerMin: 60, failureThreshold: 5, cooldownMs: 60000 };
    const st = this._get(provider);
    const now = Date.now();

    if (st.circuitOpenUntil && now < st.circuitOpenUntil) {
      return {
        allowed: false,
        reason: `Circuit open for ${provider} (${Math.ceil((st.circuitOpenUntil - now) / 1000)}s remaining)`
      };
    }
    if (st.circuitOpenUntil && now >= st.circuitOpenUntil) {
      st.circuitOpenUntil = 0;
      st.consecutiveFailures = 0;
    }

    st.timestamps = st.timestamps.filter((t) => now - t < 60000);
    if (st.timestamps.length >= cfg.maxPerMin) {
      return {
        allowed: false,
        reason: `Rate-limit budget reached for ${provider} (${cfg.maxPerMin}/min)`
      };
    }

    return { allowed: true };
  }

  recordAttempt(provider) {
    const st = this._get(provider);
    st.timestamps.push(Date.now());
  }

  recordSuccess(provider) {
    const st = this._get(provider);
    st.consecutiveFailures = 0;
    st.circuitOpenUntil = 0;
    st.lastError = null;
  }

  recordFailure(provider, errorMessage = 'Upstream error') {
    const cfg = this.limits[provider] || { failureThreshold: 5, cooldownMs: 60000 };
    const st = this._get(provider);
    st.consecutiveFailures += 1;
    st.lastError = errorMessage;
    if (st.consecutiveFailures >= cfg.failureThreshold) {
      st.circuitOpenUntil = Date.now() + cfg.cooldownMs;
    }
  }

  getStatus(provider) {
    const cfg = this.limits[provider] || { maxPerMin: 60, failureThreshold: 5, cooldownMs: 60000 };
    const st = this._get(provider);
    const now = Date.now();
    st.timestamps = st.timestamps.filter((t) => now - t < 60000);
    const circuitOpen = Boolean(st.circuitOpenUntil && now < st.circuitOpenUntil);
    return {
      requestsLastMin: st.timestamps.length,
      budgetPerMin: cfg.maxPerMin,
      consecutiveFailures: st.consecutiveFailures,
      circuitOpen,
      circuitRetryInSec: circuitOpen ? Math.ceil((st.circuitOpenUntil - now) / 1000) : 0
    };
  }

  reset() {
    this.state.clear();
  }
}

module.exports = { ProviderGuard };
