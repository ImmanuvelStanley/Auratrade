// Client-side quantitative technical indicators for StockChart overlays and sub-panes

export function computeEMA(candles = [], period = 20) {
  if (!Array.isArray(candles) || candles.length === 0) return [];
  const k = 2 / (period + 1);
  const out = [];
  let ema = Number(candles[0]?.close || 0);
  candles.forEach((c, idx) => {
    const close = Number(c?.close || 0);
    if (idx === 0) {
      ema = close;
    } else {
      ema = close * k + ema * (1 - k);
    }
    out.push(ema);
  });
  return out;
}

export function computeBollingerBands(candles = [], period = 20, mult = 2) {
  if (!Array.isArray(candles) || candles.length === 0) return [];
  return candles.map((_, idx) => {
    const start = Math.max(0, idx - period + 1);
    const slice = candles.slice(start, idx + 1);
    const closes = slice.map((c) => Number(c?.close || 0));
    const mean = closes.reduce((s, v) => s + v, 0) / Math.max(1, closes.length);
    const variance = closes.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, closes.length);
    const std = Math.sqrt(variance);
    return {
      mid: mean,
      upper: mean + mult * std,
      lower: Math.max(0, mean - mult * std)
    };
  });
}

export function computeRSI(candles = [], period = 14) {
  if (!Array.isArray(candles) || candles.length === 0) return [];
  const rsi = new Array(candles.length).fill(50);
  let avgGain = 0;
  let avgLoss = 0;

  for (let i = 1; i < candles.length; i++) {
    const diff = Number(candles[i]?.close || 0) - Number(candles[i - 1]?.close || 0);
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;

    if (i <= period) {
      avgGain += gain / period;
      avgLoss += loss / period;
      if (i === period) {
        const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
        rsi[i] = 100 - 100 / (1 + rs);
      } else {
        rsi[i] = 50;
      }
    } else {
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      const rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
      rsi[i] = 100 - 100 / (1 + rs);
    }
  }
  return rsi;
}

export function computeMACD(candles = [], fast = 12, slow = 26, signalPeriod = 9) {
  if (!Array.isArray(candles) || candles.length === 0) return [];
  const emaFast = computeEMA(candles, fast);
  const emaSlow = computeEMA(candles, slow);
  const macdLine = emaFast.map((v, i) => v - (emaSlow[i] || 0));

  const kSig = 2 / (signalPeriod + 1);
  let sig = macdLine[0] || 0;
  return macdLine.map((val, idx) => {
    sig = idx === 0 ? val : val * kSig + sig * (1 - kSig);
    return {
      macd: val,
      signal: sig,
      hist: val - sig
    };
  });
}
