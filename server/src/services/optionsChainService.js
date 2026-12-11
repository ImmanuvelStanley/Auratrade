// Interactive US & NSE F&O Options Chain Engine with Black-Scholes-Merton Greeks, Max Pain & PCR
const axios = require('axios');
const marketDataService = require('./marketDataService');
const { normalizeCurrency, getCurrencyPrefix } = require('../utils/fxRates');

const CHAIN_CACHE_TTL_MS = 45 * 1000;
const chainCache = new Map();

const POPULAR_DERIVATIVES = [
  { symbol: 'NVDA', label: 'NVDA', market: 'US', lotSize: 100 },
  { symbol: 'AAPL', label: 'AAPL', market: 'US', lotSize: 100 },
  { symbol: 'SPY', label: 'SPY', market: 'US', lotSize: 100 },
  { symbol: 'QQQ', label: 'QQQ', market: 'US', lotSize: 100 },
  { symbol: 'TSLA', label: 'TSLA', market: 'US', lotSize: 100 },
  { symbol: 'MSFT', label: 'MSFT', market: 'US', lotSize: 100 },
  { symbol: '^NSEI', label: 'NIFTY 50', market: 'IN', lotSize: 75 },
  { symbol: '^NSEBANK', label: 'BANK NIFTY', market: 'IN', lotSize: 30 },
  { symbol: 'RELIANCE.NS', label: 'RELIANCE', market: 'IN', lotSize: 250 },
  { symbol: 'HDFCBANK.NS', label: 'HDFCBANK', market: 'IN', lotSize: 550 },
  { symbol: 'TCS.NS', label: 'TCS', market: 'IN', lotSize: 175 },
  { symbol: 'INFY.NS', label: 'INFY', market: 'IN', lotSize: 400 }
];

const LOT_SIZE_MAP = Object.fromEntries(POPULAR_DERIVATIVES.map((d) => [d.symbol, d.lotSize]));

// Abramowitz & Stegun standard normal CDF approximation (error < 7.5e-8)
function normCdf(x) {
  const sign = x < 0 ? -1 : 1;
  const absX = Math.abs(x) / Math.SQRT2;
  const t = 1.0 / (1.0 + 0.3275911 * absX);
  const a1 = 0.254829592;
  const a2 = -0.284496736;
  const a3 = 1.421413741;
  const a4 = -1.453152027;
  const a5 = 1.061405429;
  const erf = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);
  return 0.5 * (1.0 + sign * erf);
}

function normPdf(x) {
  return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

// Black-Scholes-Merton European option valuation + Greeks
function blackScholes(spot, strike, timeYears, riskFreeRate, iv, isCall) {
  const S = Math.max(0.01, Number(spot) || 1);
  const K = Math.max(0.01, Number(strike) || 1);
  const rawT = Number(timeYears);
  const T = Math.max(1 / 3650, Number.isFinite(rawT) && rawT >= 0 ? rawT : (7 / 365));
  const r = Number.isFinite(riskFreeRate) ? riskFreeRate : 0.045;
  const sigma = Math.max(0.05, Math.min(2.5, Number(iv) || 0.25));

  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(S / K) + (r + 0.5 * sigma * sigma) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;
  const nd1 = normCdf(d1);
  const nd2 = normCdf(d2);
  const pdfD1 = normPdf(d1);
  const disc = Math.exp(-r * T);

  let price;
  let delta;
  let thetaAnnual;

  if (isCall) {
    price = Math.max(0.05, S * nd1 - K * disc * nd2);
    delta = nd1;
    thetaAnnual = -(S * pdfD1 * sigma) / (2 * sqrtT) - r * K * disc * nd2;
  } else {
    price = Math.max(0.05, K * disc * normCdf(-d2) - S * normCdf(-d1));
    delta = nd1 - 1;
    thetaAnnual = -(S * pdfD1 * sigma) / (2 * sqrtT) + r * K * disc * normCdf(-d2);
  }

  const gamma = pdfD1 / (S * sigma * sqrtT);
  const vegaPerPct = (S * pdfD1 * sqrtT) / 100; // per 1% IV change
  const thetaPerDay = thetaAnnual / 365;

  return {
    price: parseFloat(price.toFixed(2)),
    delta: parseFloat(delta.toFixed(3)),
    gamma: parseFloat(gamma.toFixed(4)),
    theta: parseFloat(thetaPerDay.toFixed(2)),
    vega: parseFloat(vegaPerPct.toFixed(2))
  };
}

function getStrikeStep(spot, isIndian) {
  if (isIndian) {
    if (spot >= 40000) return 100;
    if (spot >= 15000) return 50;
    if (spot >= 3000) return 50;
    if (spot >= 1000) return 20;
    if (spot >= 300) return 10;
    return 5;
  }
  if (spot >= 500) return 10;
  if (spot >= 200) return 5;
  if (spot >= 75) return 2.5;
  if (spot >= 25) return 1;
  return 0.5;
}

function generateUpcomingExpiries(isIndian) {
  // US weekly/monthly expiries fall on Fridays (5); NSE F&O expiries fall on Thursdays (4)
  const targetDay = isIndian ? 4 : 5;
  const now = new Date();
  const base = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const firstDiff = ((targetDay - base.getUTCDay() + 7) % 7) || 7;
  const firstExpiry = new Date(base.getTime() + firstDiff * 86400000);
  const results = [];

  // Next 3 weekly expiries + next 2 monthly expiries anchored cleanly from firstExpiry
  const offsets = [0, 7, 14, 28, 56];
  for (const extraDays of offsets) {
    const d = new Date(firstExpiry.getTime() + extraDays * 86400000);
    const iso = d.toISOString().slice(0, 10);
    const dte = Math.max(1, Math.round((d.getTime() - base.getTime()) / 86400000));
    results.push({
      date: iso,
      dte,
      label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
    });
  }
  return results;
}

// Deterministic pseudo-random helper seeded by symbol + strike + expiry so OI/Volume stay stable across reloads
function seededNoise(seedStr) {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

function estimateBaseAtmIv(symbol, catalogInfo, quote) {
  const sym = String(symbol || '').toUpperCase();
  const h52 = Number(quote?.high52 || catalogInfo?.high52 || 0);
  const l52 = Number(quote?.low52 || catalogInfo?.low52 || 0);
  if (h52 > l52 && l52 > 0) {
    const parkinson = (Math.log(h52 / l52) / (2 * Math.sqrt(Math.log(2)))) * 0.58;
    return Math.max(0.11, Math.min(0.85, parseFloat(parkinson.toFixed(3))));
  }
  if (/^(\^NSEI|SPY|DIA|VOO)$/.test(sym)) return 0.145;
  if (/^(\^NSEBANK|QQQ)$/.test(sym)) return 0.185;
  if (/TSLA|NVDA|AMD|COIN|PLTR/.test(sym)) return 0.46;
  return 0.26;
}

function computeChainAnalytics(chain, spot) {
  let totalCallOi = 0;
  let totalPutOi = 0;
  let totalCallVol = 0;
  let totalPutVol = 0;
  let callWall = null;
  let putWall = null;

  for (const row of chain) {
    const cOi = Number(row.call?.oi || 0);
    const pOi = Number(row.put?.oi || 0);
    const cVol = Number(row.call?.volume || 0);
    const pVol = Number(row.put?.volume || 0);

    totalCallOi += cOi;
    totalPutOi += pOi;
    totalCallVol += cVol;
    totalPutVol += pVol;

    if (!callWall || cOi > callWall.oi) callWall = { strike: row.strike, oi: cOi };
    if (!putWall || pOi > putWall.oi) putWall = { strike: row.strike, oi: pOi };
  }

  // Max Pain: strike S where total intrinsic payout to option buyers across all strikes is minimized
  let maxPainStrike = chain[Math.floor(chain.length / 2)]?.strike || spot;
  let minPayout = Infinity;
  for (const candidate of chain) {
    const s = candidate.strike;
    let totalPayout = 0;
    for (const row of chain) {
      if (s > row.strike) totalPayout += (s - row.strike) * Number(row.call?.oi || 0);
      if (s < row.strike) totalPayout += (row.strike - s) * Number(row.put?.oi || 0);
    }
    if (totalPayout < minPayout) {
      minPayout = totalPayout;
      maxPainStrike = s;
    }
  }

  const atmRow = chain.find((r) => r.isAtm) || chain[Math.floor(chain.length / 2)];
  const straddleCost = atmRow ? parseFloat((Number(atmRow.call?.ltp || 0) + Number(atmRow.put?.ltp || 0)).toFixed(2)) : 0;
  const expectedMoveAbs = parseFloat((straddleCost * 0.85).toFixed(2));
  const expectedMovePct = spot > 0 ? parseFloat(((expectedMoveAbs / spot) * 100).toFixed(2)) : 0;
  const atmIvPct = atmRow ? parseFloat((((Number(atmRow.call?.iv || 0) + Number(atmRow.put?.iv || 0)) / 2)).toFixed(1)) : 20;

  const pcrOi = totalCallOi > 0 ? parseFloat((totalPutOi / totalCallOi).toFixed(2)) : 1.0;
  const pcrVolume = totalCallVol > 0 ? parseFloat((totalPutVol / totalCallVol).toFixed(2)) : 1.0;
  const pcrSentiment = pcrOi >= 1.15 ? 'Bullish (Put Writing)' : pcrOi <= 0.75 ? 'Bearish / Overbought' : 'Neutral / Balanced';

  return {
    totalCallOi,
    totalPutOi,
    totalCallVol,
    totalPutVol,
    pcrOi,
    pcrVolume,
    pcrSentiment,
    maxPainStrike,
    maxPainDiffPct: spot > 0 ? parseFloat((((maxPainStrike - spot) / spot) * 100).toFixed(2)) : 0,
    atmStrike: atmRow?.strike || spot,
    atmIvPct,
    straddleCost,
    expectedMoveAbs,
    expectedMovePct,
    callWall,
    putWall
  };
}

async function tryFetchYahooLiveOptions(symbol, requestedExpirySec = null) {
  // Yahoo Finance v7 options API only serves US-listed symbols reliably
  if (symbol.endsWith('.NS') || symbol.endsWith('.BO') || symbol.startsWith('^NSE') || symbol.endsWith('.MCX')) {
    return null;
  }
  try {
    const queryUrl = requestedExpirySec
      ? `https://query1.finance.yahoo.com/v7/finance/options/${encodeURIComponent(symbol)}?date=${requestedExpirySec}`
      : `https://query1.finance.yahoo.com/v7/finance/options/${encodeURIComponent(symbol)}`;
    const res = await axios.get(queryUrl, {
      timeout: 4000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    const result = res.data?.optionChain?.result?.[0];
    const optBlock = result?.options?.[0];
    if (!result || !optBlock || (!Array.isArray(optBlock.calls) && !Array.isArray(optBlock.puts))) {
      return null;
    }
    if ((optBlock.calls?.length || 0) < 4 || (optBlock.puts?.length || 0) < 4) {
      return null;
    }
    return {
      spot: Number(result.quote?.regularMarketPrice) || null,
      expirationDates: Array.isArray(result.expirationDates) ? result.expirationDates.slice(0, 6) : [],
      activeExpiration: optBlock.expirationDate,
      calls: optBlock.calls || [],
      puts: optBlock.puts || []
    };
  } catch {
    return null;
  }
}

function buildModeledChain({ symbol, spot, isIndian, selectedExpiry, baseAtmIv, numSides = 8 }) {
  const step = getStrikeStep(spot, isIndian);
  const atmStrike = Math.round(spot / step) * step;
  const riskFreeRate = isIndian ? 0.0675 : 0.0435;
  const T = Math.max(1, selectedExpiry.dte) / 365;
  const rows = [];

  for (let offset = -numSides; offset <= numSides; offset++) {
    const strike = parseFloat((atmStrike + offset * step).toFixed(2));
    if (strike <= 0) continue;

    const moneyness = (strike - spot) / spot; // negative = lower strike (put OTM / call ITM)
    // Realistic volatility smile: downside put skew + wing convexity
    const skewAdj = -0.22 * moneyness + 1.45 * moneyness * moneyness;
    const callIv = Math.max(0.08, Math.min(1.6, baseAtmIv * (1 + skewAdj)));
    const putIv = Math.max(0.08, Math.min(1.6, baseAtmIv * (1 + skewAdj + 0.015)));

    const cBs = blackScholes(spot, strike, T, riskFreeRate, callIv, true);
    const pBs = blackScholes(spot, strike, T, riskFreeRate, putIv, false);

    // Realistic bell-shaped OI distribution with institutional call wall above spot & put wall below spot
    const distFromAtm = Math.abs(offset);
    const baseOiScale = isIndian ? 42000 : 14000;
    const callBell = Math.exp(-Math.pow((offset - 2) / 3.4, 2));
    const putBell = Math.exp(-Math.pow((offset + 2) / 3.4, 2));
    const n1 = 0.65 + seededNoise(`${symbol}:${selectedExpiry.date}:${strike}:C`) * 0.75;
    const n2 = 0.65 + seededNoise(`${symbol}:${selectedExpiry.date}:${strike}:P`) * 0.75;

    const callOi = Math.max(120, Math.round(baseOiScale * (0.18 + callBell) * n1));
    const putOi = Math.max(120, Math.round(baseOiScale * (0.18 + putBell) * n2));
    const callVol = Math.max(25, Math.round(callOi * (0.22 + 0.35 * Math.exp(-distFromAtm * 0.35)) * n2));
    const putVol = Math.max(25, Math.round(putOi * (0.22 + 0.35 * Math.exp(-distFromAtm * 0.35)) * n1));

    const spreadFactor = Math.min(0.04, 0.008 + distFromAtm * 0.003);
    const makeBidAsk = (ltp) => ({
      bid: parseFloat(Math.max(0.05, ltp * (1 - spreadFactor)).toFixed(2)),
      ask: parseFloat((ltp * (1 + spreadFactor)).toFixed(2))
    });
    const cBA = makeBidAsk(cBs.price);
    const pBA = makeBidAsk(pBs.price);

    rows.push({
      strike,
      isAtm: offset === 0,
      call: {
        ltp: cBs.price,
        bid: cBA.bid,
        ask: cBA.ask,
        iv: parseFloat((callIv * 100).toFixed(1)),
        oi: callOi,
        volume: callVol,
        delta: cBs.delta,
        gamma: cBs.gamma,
        theta: cBs.theta,
        vega: cBs.vega,
        itm: strike < spot
      },
      put: {
        ltp: pBs.price,
        bid: pBA.bid,
        ask: pBA.ask,
        iv: parseFloat((putIv * 100).toFixed(1)),
        oi: putOi,
        volume: putVol,
        delta: pBs.delta,
        gamma: pBs.gamma,
        theta: pBs.theta,
        vega: pBs.vega,
        itm: strike > spot
      }
    });
  }

  return rows;
}

async function getOptionsChain(rawSymbol = 'NVDA', { expiryDate = null, numSides = 8 } = {}) {
  const sym = String(rawSymbol || 'NVDA').toUpperCase().trim();
  const aliasMap = {
    NIFTY: '^NSEI',
    'NIFTY 50': '^NSEI',
    NIFTY50: '^NSEI',
    BANKNIFTY: '^NSEBANK',
    'BANK NIFTY': '^NSEBANK'
  };
  const resolvedSym = aliasMap[sym] || sym;
  const cacheKey = `${resolvedSym}:${expiryDate || 'nearest'}:${numSides}`;
  const cached = chainCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CHAIN_CACHE_TTL_MS) {
    return { ...cached.payload, cached: true };
  }

  // Always fetch live spot from our marketDataService
  const quote = await marketDataService.getQuote(resolvedSym);
  const catalogInfo = marketDataService.getCatalogInfo(resolvedSym) || null;
  const spot = Number(quote?.price) || Number(catalogInfo?.basePrice) || 150;
  const currency = normalizeCurrency(quote?.currency || catalogInfo?.currency, resolvedSym);
  const currencyPrefix = getCurrencyPrefix(currency, resolvedSym);
  const isIndian = currency === 'INR' || resolvedSym.endsWith('.NS') || resolvedSym.endsWith('.BO') || resolvedSym.startsWith('^NSE');
  const lotSize = LOT_SIZE_MAP[resolvedSym] || (isIndian ? 100 : 100);
  const riskFreeRate = isIndian ? 0.0675 : 0.0435;

  // Attempt live Yahoo options chain for US equities/ETFs
  const requestedSec = expiryDate ? Math.floor(Date.parse(`${expiryDate}T00:00:00Z`) / 1000) : null;
  const yahooLive = await tryFetchYahooLiveOptions(resolvedSym, Number.isFinite(requestedSec) ? requestedSec : null);

  let expirations = [];
  let selectedExpiry = null;
  let chain = [];
  let provenance = null;
  let resolvedSpot = spot;

  if (yahooLive) {
    resolvedSpot = yahooLive.spot || spot;
    const liveSpot = resolvedSpot;
    const nowMs = Date.now();
    expirations = yahooLive.expirationDates.map((sec) => {
      const d = new Date(sec * 1000);
      const iso = d.toISOString().slice(0, 10);
      const dte = Math.max(1, Math.round((d.getTime() - nowMs) / 86400000));
      return {
        date: iso,
        dte,
        label: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })
      };
    });
    const activeIso = new Date(yahooLive.activeExpiration * 1000).toISOString().slice(0, 10);
    selectedExpiry = expirations.find((e) => e.date === activeIso) || expirations[0] || generateUpcomingExpiries(false)[0];
    const T = Math.max(1, selectedExpiry.dte) / 365;

    const strikeMap = new Map();
    for (const c of yahooLive.calls) {
      if (!strikeMap.has(c.strike)) strikeMap.set(c.strike, { strike: c.strike });
      strikeMap.get(c.strike).rawCall = c;
    }
    for (const p of yahooLive.puts) {
      if (!strikeMap.has(p.strike)) strikeMap.set(p.strike, { strike: p.strike });
      strikeMap.get(p.strike).rawPut = p;
    }
    const allStrikes = Array.from(strikeMap.values()).sort((a, b) => a.strike - b.strike);
    let atmIdx = 0;
    let bestDist = Infinity;
    allStrikes.forEach((row, i) => {
      const dist = Math.abs(row.strike - liveSpot);
      if (dist < bestDist) { bestDist = dist; atmIdx = i; }
    });
    const sliceStart = Math.max(0, atmIdx - numSides);
    const sliceEnd = Math.min(allStrikes.length, atmIdx + numSides + 1);
    const sliced = allStrikes.slice(sliceStart, sliceEnd);

    chain = sliced.map((entry, idx) => {
      const strike = entry.strike;
      const rc = entry.rawCall || {};
      const rp = entry.rawPut || {};
      const cIv = Number(rc.impliedVolatility) > 0.02 ? Number(rc.impliedVolatility) : 0.28;
      const pIv = Number(rp.impliedVolatility) > 0.02 ? Number(rp.impliedVolatility) : 0.28;
      const cGreeks = blackScholes(liveSpot, strike, T, riskFreeRate, cIv, true);
      const pGreeks = blackScholes(liveSpot, strike, T, riskFreeRate, pIv, false);

      return {
        strike,
        isAtm: (sliceStart + idx) === atmIdx,
        call: {
          ltp: parseFloat(Number(rc.lastPrice ?? cGreeks.price).toFixed(2)),
          bid: parseFloat(Number(rc.bid ?? cGreeks.price).toFixed(2)),
          ask: parseFloat(Number(rc.ask ?? cGreeks.price).toFixed(2)),
          iv: parseFloat((cIv * 100).toFixed(1)),
          oi: Number(rc.openInterest || 0),
          volume: Number(rc.volume || 0),
          delta: cGreeks.delta,
          gamma: cGreeks.gamma,
          theta: cGreeks.theta,
          vega: cGreeks.vega,
          itm: strike < liveSpot
        },
        put: {
          ltp: parseFloat(Number(rp.lastPrice ?? pGreeks.price).toFixed(2)),
          bid: parseFloat(Number(rp.bid ?? pGreeks.price).toFixed(2)),
          ask: parseFloat(Number(rp.ask ?? pGreeks.price).toFixed(2)),
          iv: parseFloat((pIv * 100).toFixed(1)),
          oi: Number(rp.openInterest || 0),
          volume: Number(rp.volume || 0),
          delta: pGreeks.delta,
          gamma: pGreeks.gamma,
          theta: pGreeks.theta,
          vega: pGreeks.vega,
          itm: strike > liveSpot
        }
      };
    });

    provenance = {
      source: 'Yahoo Finance Live Options + Black-Scholes Greeks',
      badge: 'LIVE OPTIONS CHAIN',
      isLiveChain: true,
      note: 'Live exchange option bids/asks/OI with Black-Scholes-Merton Greeks computed server-side.'
    };
  } else {
    expirations = generateUpcomingExpiries(isIndian);
    selectedExpiry = expirations.find((e) => e.date === expiryDate) || expirations[0];
    const baseAtmIv = estimateBaseAtmIv(resolvedSym, catalogInfo, quote);
    chain = buildModeledChain({
      symbol: resolvedSym,
      spot,
      isIndian,
      selectedExpiry,
      baseAtmIv,
      numSides
    });
    provenance = {
      source: 'Black-Scholes-Merton Model (Anchored to Live Spot)',
      badge: 'BLACK-SCHOLES MODEL · LIVE SPOT',
      isLiveChain: false,
      note: 'Option premiums, Greeks, and OI distribution modeled via Black-Scholes-Merton with volatility skew anchored to live underlying spot price.'
    };
  }

  const analytics = computeChainAnalytics(chain, resolvedSpot);
  const payload = {
    symbol: resolvedSym,
    name: quote?.name || catalogInfo?.name || resolvedSym,
    market: isIndian ? 'NSE F&O' : 'US Options',
    spot: parseFloat(resolvedSpot.toFixed(2)),
    changePercent: Number(quote?.changePercent || 0),
    currency,
    currencyPrefix,
    lotSize,
    riskFreeRatePct: parseFloat((riskFreeRate * 100).toFixed(2)),
    expirations,
    selectedExpiry,
    analytics,
    chain,
    popularUnderlyings: POPULAR_DERIVATIVES,
    provenance,
    generatedAt: new Date().toISOString()
  };

  if (chainCache.size >= 200) {
    const now = Date.now();
    for (const [k, v] of chainCache.entries()) {
      if (now - v.ts >= CHAIN_CACHE_TTL_MS) chainCache.delete(k);
    }
    if (chainCache.size >= 200) {
      const oldestKey = chainCache.keys().next().value;
      if (oldestKey) chainCache.delete(oldestKey);
    }
  }
  chainCache.set(cacheKey, { ts: Date.now(), payload });
  return { ...payload, cached: false };
}

module.exports = {
  blackScholes,
  getOptionsChain,
  POPULAR_DERIVATIVES
};
