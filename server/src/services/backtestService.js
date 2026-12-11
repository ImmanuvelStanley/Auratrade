// Quantitative Strategy Backtesting Engine (Zero-Lookahead Bar-by-Bar Simulation)
const marketDataService = require('./marketDataService');
const { normalizeCurrency, getCurrencyPrefix } = require('../utils/fxRates');

const VALID_STRATEGIES = [
  'ema_crossover',
  'rsi_mean_reversion',
  'macd_momentum',
  'bollinger_breakout',
  'donchian_trend'
];

function computeEma(values, period) {
  const n = values.length;
  const out = new Array(n).fill(null);
  const p = Math.max(2, Math.floor(period));
  if (n < p) return out;
  const k = 2 / (p + 1);
  let sum = 0;
  for (let i = 0; i < p; i++) sum += values[i];
  let ema = sum / p;
  out[p - 1] = ema;
  for (let i = p; i < n; i++) {
    ema = values[i] * k + ema * (1 - k);
    out[i] = ema;
  }
  return out;
}

function computeWilderRsi(closes, period = 14) {
  const n = closes.length;
  const out = new Array(n).fill(null);
  const p = Math.max(2, Math.floor(period));
  if (n <= p) return out;

  let gainSum = 0;
  let lossSum = 0;
  for (let i = 1; i <= p; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gainSum += diff;
    else lossSum += Math.abs(diff);
  }
  let avgGain = gainSum / p;
  let avgLoss = lossSum / p;
  out[p] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

  for (let i = p + 1; i < n; i++) {
    const diff = closes[i] - closes[i - 1];
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? Math.abs(diff) : 0;
    avgGain = (avgGain * (p - 1) + gain) / p;
    avgLoss = (avgLoss * (p - 1) + loss) / p;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function computeMacd(closes, fast = 12, slow = 26, signal = 9) {
  const fastEma = computeEma(closes, fast);
  const slowEma = computeEma(closes, slow);
  const macdLine = closes.map((_, i) =>
    fastEma[i] !== null && slowEma[i] !== null ? fastEma[i] - slowEma[i] : null
  );
  const validStart = macdLine.findIndex((v) => v !== null);
  const signalLine = new Array(closes.length).fill(null);
  if (validStart !== -1) {
    const sliced = macdLine.slice(validStart);
    const sigSliced = computeEma(sliced, signal);
    for (let i = 0; i < sigSliced.length; i++) {
      signalLine[validStart + i] = sigSliced[i];
    }
  }
  const hist = closes.map((_, i) =>
    macdLine[i] !== null && signalLine[i] !== null ? macdLine[i] - signalLine[i] : null
  );
  return { macdLine, signalLine, hist };
}

function computeBollinger(closes, period = 20, stdMult = 2) {
  const n = closes.length;
  const p = Math.max(5, Math.floor(period));
  const mid = new Array(n).fill(null);
  const upper = new Array(n).fill(null);
  const lower = new Array(n).fill(null);
  for (let i = p - 1; i < n; i++) {
    let sum = 0;
    for (let j = i - p + 1; j <= i; j++) sum += closes[j];
    const mean = sum / p;
    let varSum = 0;
    for (let j = i - p + 1; j <= i; j++) varSum += Math.pow(closes[j] - mean, 2);
    const sd = Math.sqrt(varSum / p);
    mid[i] = mean;
    upper[i] = mean + stdMult * sd;
    lower[i] = mean - stdMult * sd;
  }
  return { mid, upper, lower };
}

function normalizeBarTimeMs(bar, idx, total) {
  if (bar.timestamp && Number.isFinite(Number(bar.timestamp))) return Number(bar.timestamp);
  if (typeof bar.time === 'number' && Number.isFinite(bar.time)) {
    return bar.time < 1e12 ? bar.time * 1000 : bar.time;
  }
  const parsed = Date.parse(bar.time);
  if (Number.isFinite(parsed)) return parsed;
  return Date.now() - (total - 1 - idx) * 86400000;
}

async function runBacktest({
  symbol = 'NVDA',
  range = '1Y',
  strategy = 'ema_crossover',
  initialCapital = 10000,
  positionSizePct = 100,
  stopLossPct = 5,
  takeProfitPct = 12,
  feeBps = 5,
  params = {}
} = {}) {
  const sym = String(symbol || 'NVDA').toUpperCase().trim();
  if (!/^[A-Z0-9.^=\-\s]{1,20}$/.test(sym)) {
    throw new Error('Invalid ticker symbol format.');
  }

  const strat = VALID_STRATEGIES.includes(strategy) ? strategy : 'ema_crossover';
  const rawRange = String(range || '1Y').toUpperCase().trim();
  const fetchRange = (rawRange === '3M' || rawRange === '6M') ? '1Y' : (['1M', '1Y', '5Y'].includes(rawRange) ? rawRange : '1Y');

  const [rawCandles, quote] = await Promise.all([
    marketDataService.getHistoricalCandles(sym, fetchRange, null),
    marketDataService.getQuote(sym).catch(() => null)
  ]);

  if (!Array.isArray(rawCandles) || rawCandles.length < 25) {
    throw new Error(`Insufficient historical bars available to backtest ${sym}.`);
  }

  let slicedCandles = rawCandles;
  if (rawRange === '3M' && rawCandles.length > 65) slicedCandles = rawCandles.slice(-65);
  else if (rawRange === '6M' && rawCandles.length > 128) slicedCandles = rawCandles.slice(-128);

  const bars = slicedCandles.map((b, i) => {
    const tsMs = normalizeBarTimeMs(b, i, slicedCandles.length);
    const close = Number(b.close ?? b.price ?? 100);
    const open = Number(b.open ?? close);
    const high = Math.max(open, close, Number(b.high ?? close));
    const low = Math.min(open, close, Number(b.low ?? close));
    return {
      tsMs,
      date: new Date(tsMs).toISOString().slice(0, 10),
      open,
      high,
      low,
      close,
      volume: Number(b.volume || 0)
    };
  });

  const closes = bars.map((b) => b.close);
  const highs = bars.map((b) => b.high);
  const lows = bars.map((b) => b.low);

  // Clamp user parameters safely
  const startCap = Math.min(10000000, Math.max(100, Number(initialCapital) || 10000));
  const posPct = Math.min(100, Math.max(10, Number(positionSizePct) || 100)) / 100;
  const slPct = Math.min(50, Math.max(0, Number(stopLossPct) || 0)) / 100;
  const tpPct = Math.min(200, Math.max(0, Number(takeProfitPct) || 0)) / 100;
  const feeRate = Math.min(100, Math.max(0, Number(feeBps) || 0)) / 10000;

  // Precompute indicator arrays (strictly causal: bar i only reads <= i)
  const fastPeriod = Math.min(50, Math.max(3, parseInt(params.fastPeriod, 10) || 9));
  const slowPeriod = Math.min(120, Math.max(fastPeriod + 2, parseInt(params.slowPeriod, 10) || 21));
  const rsiPeriod = Math.min(30, Math.max(5, parseInt(params.rsiPeriod, 10) || 14));
  const rsiOversold = Math.min(45, Math.max(15, Number(params.rsiOversold) || 32));
  const rsiOverbought = Math.min(85, Math.max(55, Number(params.rsiOverbought) || 68));
  const channelPeriod = Math.min(60, Math.max(5, parseInt(params.channelPeriod, 10) || 20));
  const bbStd = Math.min(3.5, Math.max(1.0, Number(params.bbStd) || 2.0));

  const fastEma = strat === 'ema_crossover' ? computeEma(closes, fastPeriod) : null;
  const slowEma = strat === 'ema_crossover' ? computeEma(closes, slowPeriod) : null;
  const rsi = strat === 'rsi_mean_reversion' ? computeWilderRsi(closes, rsiPeriod) : null;
  const macd = strat === 'macd_momentum' ? computeMacd(closes, 12, 26, 9) : null;
  const bb = strat === 'bollinger_breakout' ? computeBollinger(closes, channelPeriod, bbStd) : null;

  const getSignal = (i) => {
    if (i < 2) return 0;
    if (strat === 'ema_crossover') {
      if (fastEma[i] === null || slowEma[i] === null || fastEma[i - 1] === null || slowEma[i - 1] === null) return 0;
      if (fastEma[i - 1] <= slowEma[i - 1] && fastEma[i] > slowEma[i]) return 1;
      if (fastEma[i - 1] >= slowEma[i - 1] && fastEma[i] < slowEma[i]) return -1;
      return 0;
    }
    if (strat === 'rsi_mean_reversion') {
      if (rsi[i] === null || rsi[i - 1] === null) return 0;
      if (rsi[i - 1] <= rsiOversold && rsi[i] > rsiOversold) return 1;
      if (rsi[i] >= rsiOverbought) return -1;
      return 0;
    }
    if (strat === 'macd_momentum') {
      const h = macd.hist;
      if (h[i] === null || h[i - 1] === null) return 0;
      if (h[i - 1] <= 0 && h[i] > 0) return 1;
      if (h[i - 1] >= 0 && h[i] < 0) return -1;
      return 0;
    }
    if (strat === 'bollinger_breakout') {
      if (bb.lower[i] === null || bb.mid[i] === null || bb.lower[i - 1] === null) return 0;
      if (closes[i - 1] <= bb.lower[i - 1] && closes[i] > bb.lower[i]) return 1;
      if (closes[i] >= bb.upper[i]) return -1;
      return 0;
    }
    if (strat === 'donchian_trend') {
      if (i < channelPeriod) return 0;
      let priorHigh = -Infinity;
      for (let j = i - channelPeriod; j < i; j++) priorHigh = Math.max(priorHigh, highs[j]);
      const exitWindow = Math.max(4, Math.floor(channelPeriod / 2));
      let priorLow = Infinity;
      for (let j = i - exitWindow; j < i; j++) priorLow = Math.min(priorLow, lows[j]);
      if (closes[i] > priorHigh) return 1;
      if (closes[i] < priorLow) return -1;
      return 0;
    }
    return 0;
  };

  let cash = startCap;
  let position = null; // { shares, entryPrice, entryDate, entryIndex, entryFee, stopPrice, targetPrice }
  let totalFeesUsd = 0;
  const trades = [];
  const rawEquityCurve = [];
  const firstClose = bars[0].close || 1;
  const bhShares = startCap / firstClose;
  let peakEquity = startCap;
  let maxDrawdownPct = 0;
  const barReturns = [];
  let prevEquity = startCap;

  for (let i = 0; i < bars.length; i++) {
    const bar = bars[i];
    const sig = getSignal(i);

    // 1. Check protective SL/TP or exit signal if currently in a position
    if (position) {
      let exitPrice = null;
      let exitReason = null;

      if (position.stopPrice > 0 && bar.low <= position.stopPrice) {
        exitPrice = Math.min(bar.open, position.stopPrice);
        exitReason = 'STOP_LOSS';
      } else if (position.targetPrice > 0 && bar.high >= position.targetPrice) {
        exitPrice = Math.max(bar.open, position.targetPrice);
        exitReason = 'TAKE_PROFIT';
      } else if (sig === -1) {
        exitPrice = bar.close;
        exitReason = 'SIGNAL';
      } else if (i === bars.length - 1) {
        exitPrice = bar.close;
        exitReason = 'END_OF_TEST';
      }

      if (exitPrice !== null) {
        const grossProceeds = position.shares * exitPrice;
        const exitFee = grossProceeds * feeRate;
        const netProceeds = grossProceeds - exitFee;
        cash += netProceeds;
        totalFeesUsd += exitFee;

        const entryCost = position.shares * position.entryPrice + position.entryFee;
        const pnlUsd = netProceeds - entryCost;
        const pnlPct = entryCost > 0 ? (pnlUsd / entryCost) * 100 : 0;

        trades.push({
          id: trades.length + 1,
          entryDate: position.entryDate,
          exitDate: bar.date,
          entryPrice: parseFloat(position.entryPrice.toFixed(2)),
          exitPrice: parseFloat(exitPrice.toFixed(2)),
          shares: parseFloat(position.shares.toFixed(4)),
          pnlUsd: parseFloat(pnlUsd.toFixed(2)),
          pnlPct: parseFloat(pnlPct.toFixed(2)),
          feesUsd: parseFloat((position.entryFee + exitFee).toFixed(2)),
          holdBars: Math.max(1, i - position.entryIndex),
          exitReason
        });
        position = null;
      }
    }

    // 2. Enter long position on bullish signal if flat (and not final bar)
    if (!position && sig === 1 && i < bars.length - 1) {
      const budget = cash * posPct;
      if (budget > 1) {
        const execPx = bar.close * (1 + feeRate * 0.4); // slight market slippage
        const entryFee = budget * feeRate;
        const deployable = Math.max(0, budget - entryFee);
        const shares = deployable / execPx;
        if (shares > 0) {
          cash -= budget;
          totalFeesUsd += entryFee;
          position = {
            shares,
            entryPrice: execPx,
            entryDate: bar.date,
            entryIndex: i,
            entryFee,
            stopPrice: slPct > 0 ? execPx * (1 - slPct) : 0,
            targetPrice: tpPct > 0 ? execPx * (1 + tpPct) : 0
          };
        }
      }
    }

    const markEquity = cash + (position ? position.shares * bar.close : 0);
    if (markEquity > peakEquity) peakEquity = markEquity;
    const ddPct = peakEquity > 0 ? ((markEquity - peakEquity) / peakEquity) * 100 : 0;
    if (ddPct < maxDrawdownPct) maxDrawdownPct = ddPct;

    if (i > 0 && prevEquity > 0) {
      barReturns.push((markEquity - prevEquity) / prevEquity);
    }
    prevEquity = markEquity;

    rawEquityCurve.push({
      date: bar.date,
      equity: parseFloat(markEquity.toFixed(2)),
      buyHoldEquity: parseFloat((bhShares * bar.close).toFixed(2)),
      drawdownPct: parseFloat(ddPct.toFixed(2)),
      close: parseFloat(bar.close.toFixed(2))
    });
  }

  const finalEquity = rawEquityCurve[rawEquityCurve.length - 1]?.equity ?? startCap;
  const bhFinalEquity = rawEquityCurve[rawEquityCurve.length - 1]?.buyHoldEquity ?? startCap;
  const totalReturnPct = ((finalEquity - startCap) / startCap) * 100;
  const buyAndHoldReturnPct = ((bhFinalEquity - startCap) / startCap) * 100;
  const alphaPct = totalReturnPct - buyAndHoldReturnPct;

  const spanDays = Math.max(1, (bars[bars.length - 1].tsMs - bars[0].tsMs) / 86400000);
  const years = Math.max(0.05, spanDays / 365.25);
  const cagrPct = years >= 0.2 ? (Math.pow(Math.max(0.01, finalEquity / startCap), 1 / years) - 1) * 100 : totalReturnPct;

  const wins = trades.filter((t) => t.pnlUsd > 0);
  const losses = trades.filter((t) => t.pnlUsd <= 0);
  const grossProfit = wins.reduce((s, t) => s + t.pnlUsd, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnlUsd, 0));
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : (grossProfit > 0 ? 9.99 : 0);
  const winRatePct = trades.length > 0 ? (wins.length / trades.length) * 100 : 0;
  const avgWinPct = wins.length > 0 ? wins.reduce((s, t) => s + t.pnlPct, 0) / wins.length : 0;
  const avgLossPct = losses.length > 0 ? losses.reduce((s, t) => s + t.pnlPct, 0) / losses.length : 0;
  const expectancyUsd = trades.length > 0 ? trades.reduce((s, t) => s + t.pnlUsd, 0) / trades.length : 0;
  const avgHoldBars = trades.length > 0 ? trades.reduce((s, t) => s + t.holdBars, 0) / trades.length : 0;

  // Annualized Sharpe & Sortino from equity-curve period returns
  const periodsPerYear = Math.min(252, Math.max(12, Math.round(bars.length / years)));
  const rfPerBar = 0.0425 / periodsPerYear;
  const meanRet = barReturns.length > 0 ? barReturns.reduce((s, r) => s + r, 0) / barReturns.length : 0;
  const variance = barReturns.length > 1
    ? barReturns.reduce((s, r) => s + Math.pow(r - meanRet, 2), 0) / (barReturns.length - 1)
    : 0;
  const stdDev = Math.sqrt(variance);
  const sharpeRatio = stdDev > 1e-8 ? ((meanRet - rfPerBar) / stdDev) * Math.sqrt(periodsPerYear) : 0;

  const downsideSq = barReturns.filter((r) => r < rfPerBar).map((r) => Math.pow(r - rfPerBar, 2));
  const downsideDev = downsideSq.length > 0 ? Math.sqrt(downsideSq.reduce((s, v) => s + v, 0) / barReturns.length) : 0;
  const sortinoRatio = downsideDev > 1e-8 ? ((meanRet - rfPerBar) / downsideDev) * Math.sqrt(periodsPerYear) : sharpeRatio;

  // Downsample curve cleanly to <= 160 points for crisp SVG performance
  let equityCurve = rawEquityCurve;
  if (rawEquityCurve.length > 160) {
    const stride = rawEquityCurve.length / 160;
    equityCurve = [];
    for (let k = 0; k < 160; k++) {
      equityCurve.push(rawEquityCurve[Math.min(rawEquityCurve.length - 1, Math.floor(k * stride))]);
    }
    if (equityCurve[equityCurve.length - 1] !== rawEquityCurve[rawEquityCurve.length - 1]) {
      equityCurve[equityCurve.length - 1] = rawEquityCurve[rawEquityCurve.length - 1];
    }
  }

  const currency = normalizeCurrency(quote?.currency, sym);
  const currencyPrefix = getCurrencyPrefix(currency, sym);

  return {
    symbol: sym,
    name: quote?.name || sym,
    currency,
    currencyPrefix,
    range: rawRange,
    strategy: strat,
    barsAnalyzed: bars.length,
    startDate: bars[0].date,
    endDate: bars[bars.length - 1].date,
    config: {
      initialCapital: startCap,
      positionSizePct: Math.round(posPct * 100),
      stopLossPct: parseFloat((slPct * 100).toFixed(1)),
      takeProfitPct: parseFloat((tpPct * 100).toFixed(1)),
      feeBps: parseFloat((feeRate * 10000).toFixed(1)),
      fastPeriod,
      slowPeriod,
      rsiPeriod,
      rsiOversold,
      rsiOverbought,
      channelPeriod,
      bbStd
    },
    metrics: {
      initialCapital: startCap,
      finalEquity: parseFloat(finalEquity.toFixed(2)),
      buyHoldFinalEquity: parseFloat(bhFinalEquity.toFixed(2)),
      totalReturnPct: parseFloat(totalReturnPct.toFixed(2)),
      buyAndHoldReturnPct: parseFloat(buyAndHoldReturnPct.toFixed(2)),
      alphaPct: parseFloat(alphaPct.toFixed(2)),
      cagrPct: parseFloat(cagrPct.toFixed(2)),
      maxDrawdownPct: parseFloat(maxDrawdownPct.toFixed(2)),
      sharpeRatio: parseFloat(Math.max(-9.9, Math.min(9.9, sharpeRatio)).toFixed(2)),
      sortinoRatio: parseFloat(Math.max(-9.9, Math.min(9.9, sortinoRatio)).toFixed(2)),
      profitFactor: parseFloat(Math.min(99.9, profitFactor).toFixed(2)),
      winRatePct: parseFloat(winRatePct.toFixed(1)),
      totalTrades: trades.length,
      winningTrades: wins.length,
      losingTrades: losses.length,
      avgWinPct: parseFloat(avgWinPct.toFixed(2)),
      avgLossPct: parseFloat(avgLossPct.toFixed(2)),
      expectancyUsd: parseFloat(expectancyUsd.toFixed(2)),
      avgHoldBars: parseFloat(avgHoldBars.toFixed(1)),
      totalFeesUsd: parseFloat(totalFeesUsd.toFixed(2))
    },
    equityCurve,
    trades: trades.slice(-100),
    provenance: {
      source: 'AuraTrade Zero-Lookahead Historical Backtest Engine',
      note: 'Historical simulation with configurable brokerage/slippage & SL/TP rules. Past backtest performance does not guarantee future results.'
    }
  };
}

module.exports = {
  runBacktest,
  VALID_STRATEGIES
};
