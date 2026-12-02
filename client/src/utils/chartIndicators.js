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

export function computeVWAP(candles = []) {
  if (!Array.isArray(candles) || candles.length === 0) return [];
  let cumPV = 0;
  let cumVol = 0;
  return candles.map((c) => {
    const high = Number(c?.high || c?.close || 0);
    const low = Number(c?.low || c?.close || 0);
    const close = Number(c?.close || 0);
    const vol = Math.max(1, Number(c?.volume || 10000));
    const typical = (high + low + close) / 3;
    cumPV += typical * vol;
    cumVol += vol;
    return cumVol > 0 ? cumPV / cumVol : close;
  });
}

export function computeATR(candles = [], period = 14) {
  if (!Array.isArray(candles) || candles.length === 0) return [];
  const trs = candles.map((c, idx) => {
    const high = Number(c?.high || c?.close || 0);
    const low = Number(c?.low || c?.close || 0);
    if (idx === 0) return Math.max(0.0001, high - low);
    const prevClose = Number(candles[idx - 1]?.close || c?.open || low);
    return Math.max(high - low, Math.abs(high - prevClose), Math.abs(low - prevClose));
  });

  const atr = new Array(candles.length).fill(trs[0] || 0);
  let sum = 0;
  for (let i = 0; i < trs.length; i++) {
    if (i < period) {
      sum += trs[i];
      atr[i] = sum / (i + 1);
    } else {
      atr[i] = (atr[i - 1] * (period - 1) + trs[i]) / period;
    }
  }
  return atr;
}

export function computeSupertrend(candles = [], period = 10, mult = 3) {
  if (!Array.isArray(candles) || candles.length === 0) return [];
  const atr = computeATR(candles, period);
  const out = [];
  let prevFinalUpper = 0;
  let prevFinalLower = 0;
  let prevTrend = 1; // 1 = bullish, -1 = bearish

  candles.forEach((c, idx) => {
    const high = Number(c?.high || c?.close || 0);
    const low = Number(c?.low || c?.close || 0);
    const close = Number(c?.close || 0);
    const hl2 = (high + low) / 2;
    const band = mult * (atr[idx] || 0);
    const basicUpper = hl2 + band;
    const basicLower = Math.max(0.01, hl2 - band);

    if (idx === 0) {
      prevFinalUpper = basicUpper;
      prevFinalLower = basicLower;
      prevTrend = 1;
      out.push({ value: basicLower, trend: 1 });
      return;
    }

    const prevClose = Number(candles[idx - 1]?.close || close);
    const finalUpper = basicUpper < prevFinalUpper || prevClose > prevFinalUpper ? basicUpper : prevFinalUpper;
    const finalLower = basicLower > prevFinalLower || prevClose < prevFinalLower ? basicLower : prevFinalLower;

    let trend = prevTrend;
    if (trend === 1 && close < finalLower) trend = -1;
    else if (trend === -1 && close > finalUpper) trend = 1;

    prevFinalUpper = finalUpper;
    prevFinalLower = finalLower;
    prevTrend = trend;
    out.push({
      value: trend === 1 ? finalLower : finalUpper,
      trend
    });
  });

  return out;
}
