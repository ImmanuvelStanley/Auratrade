// Institutional Portfolio Risk, Attribution & FIFO Tax-Lot Analytics Engine
const marketDataService = require('./marketDataService');
const { normalizeCurrency, getFxRateToUsd } = require('../utils/fxRates');

const RISK_FREE_RATE_PCT = 4.25; // US 10Y / T-Bill benchmark risk-free reference (%)
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const ONE_YEAR_DAYS = 365;

const REGION_LABELS = {
  north_america: 'North America',
  india: 'India (NSE/BSE)',
  india_emerging: 'India (NSE/BSE)',
  europe: 'Europe',
  asia_pacific: 'Asia-Pacific',
  asia: 'Asia-Pacific',
  asiapac: 'Asia-Pacific',
  latam_mideast: 'LatAm & Middle East',
  etf: 'Global & Indices',
  commodities: 'Bullion & Commodities',
  crypto: 'Digital Assets',
  global: 'Global & Indices'
};

function parsePercentNum(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const n = parseFloat(String(raw || '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
}

function estimateAssetRiskProfile(symbol, catalogInfo, liveQuote) {
  const sym = String(symbol || '').toUpperCase();
  const sector = String(catalogInfo?.sector || '').toLowerCase();
  const riskLevel = String(catalogInfo?.riskLevel || '').toLowerCase();

  // 1. Estimate asset beta by asset class, sector, and risk profile
  let beta = 1.0;
  if (/GOLD|XAU|GLD|GOLDBEES/.test(sym) || sector.includes('precious metal') || sector.includes('bullion')) {
    beta = 0.18;
  } else if (/SILVER|XAG|SLV/.test(sym)) {
    beta = 0.42;
  } else if (/BTC|ETH|SOL|CRYPTO|COIN/.test(sym) || sector.includes('crypto')) {
    beta = 1.85;
  } else if (/semiconductor/i.test(sector) || /NVDA|AMD|AVGO|TSM|MU/.test(sym)) {
    beta = 1.52;
  } else if (sector.includes('tech') || sector.includes('software') || sector.includes('ai')) {
    beta = 1.22;
  } else if (sector.includes('consumer cyclical') || sector.includes('automotive') || /TSLA/.test(sym)) {
    beta = 1.38;
  } else if (sector.includes('financial') || sector.includes('bank')) {
    beta = 1.08;
  } else if (sector.includes('energy') || sector.includes('oil')) {
    beta = 0.96;
  } else if (sector.includes('healthcare') || sector.includes('pharma')) {
    beta = 0.78;
  } else if (sector.includes('consumer defensive') || sector.includes('fmcg') || sector.includes('utilities')) {
    beta = 0.65;
  } else if (/SPY|VOO|NIFTY|SENSEX|DIA/.test(sym)) {
    beta = 1.0;
  }

  if (riskLevel.includes('high') || riskLevel.includes('speculative')) beta = Math.min(2.2, beta * 1.12);
  else if (riskLevel.includes('low') || riskLevel.includes('defensive')) beta = Math.max(0.15, beta * 0.92);

  // 2. Estimate annualized volatility from 52-week high/low Parkinson range estimator (fallback by beta)
  const h52 = Number(liveQuote?.high52 || catalogInfo?.high52 || 0);
  const l52 = Number(liveQuote?.low52 || catalogInfo?.low52 || 0);
  let annualVolPct;
  if (h52 > l52 && l52 > 0) {
    // Scaled 52-week Parkinson range volatility approximation, bounded to realistic equity/commodity bands
    const logRange = Math.log(h52 / l52);
    annualVolPct = Math.min(85, Math.max(8, (logRange / (2 * Math.sqrt(Math.log(2)))) * 62));
  } else {
    annualVolPct = Math.min(75, Math.max(9, beta * 17.5));
  }

  return {
    beta: parseFloat(beta.toFixed(2)),
    annualVolPct: parseFloat(annualVolPct.toFixed(1))
  };
}

function resolveRegionLabel(symbol, catalogInfo) {
  const sym = String(symbol || '').toUpperCase();
  if (catalogInfo?.region && REGION_LABELS[catalogInfo.region]) {
    return REGION_LABELS[catalogInfo.region];
  }
  if (sym.endsWith('.NS') || sym.endsWith('.BO') || sym.endsWith('.MCX') || /NIFTY|SENSEX/.test(sym)) {
    return 'India (NSE/BSE)';
  }
  if (/GOLD|SILVER|XAU|XAG|BRENT|WTI|CRUDE/.test(sym)) return 'Bullion & Commodities';
  if (/BTC|ETH|SOL/.test(sym)) return 'Digital Assets';
  if (sym.endsWith('.L') || sym.endsWith('.DE') || sym.endsWith('.PA')) return 'Europe';
  if (sym.endsWith('.T') || sym.endsWith('.HK') || sym.endsWith('.SS')) return 'Asia-Pacific';
  return 'North America';
}

function resolveSectorLabel(symbol, catalogInfo) {
  if (catalogInfo?.sector) return catalogInfo.sector;
  const sym = String(symbol || '').toUpperCase();
  if (/GOLD|SILVER|XAU|XAG|\.MCX/.test(sym)) return 'Bullion & Commodities';
  if (/BTC|ETH|SOL/.test(sym)) return 'Digital Assets';
  if (/SPY|QQQ|DIA|NIFTY|SENSEX|IWM|VOO/.test(sym)) return 'Indices & ETFs';
  return 'Diversified Equities';
}

function buildFifoTaxReport(transactions, enrichedHoldings, catalogMap) {
  const nowMs = Date.now();
  const fifoQueues = new Map(); // symbol -> [{ remaining, buyPrice, buyTs, buyFeesPerShare }]
  const closedLots = [];
  let realizedStcg = 0;
  let realizedLtcg = 0;
  let totalFeesPaid = 0;

  const chrono = [...(transactions || [])].reverse();
  for (const tx of chrono) {
    const type = String(tx.type || '').toUpperCase();
    const sym = String(tx.symbol || '').toUpperCase();
    const qty = Number(tx.shares || 0);
    const px = Number(tx.price || 0);
    const fee = Number(tx.commissionUsd || 0);
    const tsMs = tx.timestamp ? Date.parse(tx.timestamp) : nowMs;
    const validTs = Number.isFinite(tsMs) ? tsMs : nowMs;

    if (fee > 0) totalFeesPaid += fee;
    if (!sym || qty <= 0) continue;

    if (type === 'BUY' || type === 'IMPORT') {
      if (!fifoQueues.has(sym)) fifoQueues.set(sym, []);
      fifoQueues.get(sym).push({
        remaining: qty,
        buyPrice: px,
        buyTs: validTs,
        buyFeesPerShare: type === 'BUY' && qty > 0 ? fee / qty : 0
      });
    } else if (type === 'SELL') {
      let toMatch = qty;
      const sellFeePerShare = qty > 0 ? fee / qty : 0;
      const queue = fifoQueues.get(sym) || [];
      while (toMatch > 1e-6 && queue.length > 0) {
        const lot = queue[0];
        const used = Math.min(lot.remaining, toMatch);
        const lotFees = (lot.buyFeesPerShare + sellFeePerShare) * used;
        const gain = used * (px - lot.buyPrice) - lotFees;
        const holdDays = Math.max(0, Math.round((validTs - lot.buyTs) / ONE_DAY_MS));
        const term = holdDays >= ONE_YEAR_DAYS ? 'LTCG' : 'STCG';

        if (term === 'LTCG') realizedLtcg += gain;
        else realizedStcg += gain;

        closedLots.push({
          id: `${tx.id || 'tx'}_${closedLots.length}`,
          symbol: sym,
          shares: Math.round(used * 10000) / 10000,
          buyDate: new Date(lot.buyTs).toISOString(),
          sellDate: new Date(validTs).toISOString(),
          buyPrice: parseFloat(lot.buyPrice.toFixed(4)),
          sellPrice: parseFloat(px.toFixed(4)),
          fees: parseFloat(lotFees.toFixed(2)),
          gain: parseFloat(gain.toFixed(2)),
          holdDays,
          term
        });

        lot.remaining -= used;
        toMatch -= used;
        if (lot.remaining <= 1e-6) queue.shift();
      }
    }
  }

  // Construct Open Tax Lots aligned with live holdings
  const openLots = [];
  let estAnnualDividendsUsd = 0;

  for (const h of enrichedHoldings || []) {
    const sym = String(h.symbol || '').toUpperCase();
    const cat = catalogMap.get(sym) || null;
    const divYieldPct = parsePercentNum(cat?.dividendYield ?? h.dividendYield ?? 0);
    const annualDivForHolding = ((Number(h.currentValue) || 0) * divYieldPct) / 100;
    estAnnualDividendsUsd += annualDivForHolding;

    const queue = (fifoQueues.get(sym) || []).filter((l) => l.remaining > 1e-5);
    const livePx = Number(h.currentPrice || h.averagePrice || 0);

    if (queue.length > 0) {
      let accountedShares = 0;
      for (const lot of queue) {
        const sh = Math.round(lot.remaining * 10000) / 10000;
        accountedShares += sh;
        const holdDays = Math.max(0, Math.round((nowMs - lot.buyTs) / ONE_DAY_MS));
        const term = holdDays >= ONE_YEAR_DAYS ? 'LTCG' : 'STCG';
        const costBasis = sh * lot.buyPrice;
        const currentValue = sh * livePx;
        openLots.push({
          symbol: sym,
          shares: sh,
          buyDate: new Date(lot.buyTs).toISOString(),
          costPerShare: parseFloat(lot.buyPrice.toFixed(4)),
          costBasis: parseFloat(costBasis.toFixed(2)),
          currentValue: parseFloat(currentValue.toFixed(2)),
          unrealizedGain: parseFloat((currentValue - costBasis).toFixed(2)),
          holdDays,
          daysToLtcg: Math.max(0, ONE_YEAR_DAYS - holdDays),
          term,
          dividendYieldPct: parseFloat(divYieldPct.toFixed(2)),
          estAnnualDivUsd: parseFloat(((currentValue * divYieldPct) / 100).toFixed(2)),
          source: 'Executed Order'
        });
      }
      // Reconcile any imported/opening shares not present in BUY history
      const remainder = Math.round((Number(h.shares || 0) - accountedShares) * 10000) / 10000;
      if (remainder > 0.0005) {
        const costBasis = remainder * Number(h.averagePrice || livePx);
        const currentValue = remainder * livePx;
        openLots.push({
          symbol: sym,
          shares: remainder,
          buyDate: new Date(nowMs).toISOString(),
          costPerShare: parseFloat(Number(h.averagePrice || livePx).toFixed(4)),
          costBasis: parseFloat(costBasis.toFixed(2)),
          currentValue: parseFloat(currentValue.toFixed(2)),
          unrealizedGain: parseFloat((currentValue - costBasis).toFixed(2)),
          holdDays: 0,
          daysToLtcg: ONE_YEAR_DAYS,
          term: 'STCG',
          dividendYieldPct: parseFloat(divYieldPct.toFixed(2)),
          estAnnualDivUsd: parseFloat(((currentValue * divYieldPct) / 100).toFixed(2)),
          source: 'Imported Balance'
        });
      }
    } else if (Number(h.shares) > 0) {
      const sh = Math.round(Number(h.shares) * 10000) / 10000;
      const costBasis = sh * Number(h.averagePrice || livePx);
      const currentValue = sh * livePx;
      openLots.push({
        symbol: sym,
        shares: sh,
        buyDate: new Date(nowMs).toISOString(),
        costPerShare: parseFloat(Number(h.averagePrice || livePx).toFixed(4)),
        costBasis: parseFloat(costBasis.toFixed(2)),
        currentValue: parseFloat(currentValue.toFixed(2)),
        unrealizedGain: parseFloat((currentValue - costBasis).toFixed(2)),
        holdDays: 0,
        daysToLtcg: ONE_YEAR_DAYS,
        term: 'STCG',
        dividendYieldPct: parseFloat(divYieldPct.toFixed(2)),
        estAnnualDivUsd: parseFloat(((currentValue * divYieldPct) / 100).toFixed(2)),
        source: 'Imported Balance'
      });
    }
  }

  return {
    realizedStcg: parseFloat(realizedStcg.toFixed(2)),
    realizedLtcg: parseFloat(realizedLtcg.toFixed(2)),
    totalRealizedTaxable: parseFloat((realizedStcg + realizedLtcg).toFixed(2)),
    totalFeesPaid: parseFloat(totalFeesPaid.toFixed(2)),
    estAnnualDividendsUsd: parseFloat(estAnnualDividendsUsd.toFixed(2)),
    closedLotsCount: closedLots.length,
    openLotsCount: openLots.length,
    closedLots: closedLots.slice(-100).reverse(),
    openLots
  };
}

function toSortedExposureArray(mapObj, totalDenominator) {
  const denom = totalDenominator > 0 ? totalDenominator : 1;
  return Object.entries(mapObj)
    .filter(([, val]) => val > 0.005)
    .map(([label, value]) => ({
      label,
      valueUsd: parseFloat(value.toFixed(2)),
      weightPct: parseFloat(((value / denom) * 100).toFixed(1))
    }))
    .sort((a, b) => b.valueUsd - a.valueUsd);
}

async function computePortfolioAnalytics(portfolio, enrichedHoldingsInput = null) {
  const cashBalance = Number(portfolio?.cashBalance || 0);
  const transactions = Array.isArray(portfolio?.transactions) ? portfolio.transactions : [];
  const rawHoldings = Array.isArray(portfolio?.holdings) ? portfolio.holdings : [];

  // Enrich holdings if caller did not pass pre-enriched rows
  const catalogMap = new Map();
  let enrichedHoldings = enrichedHoldingsInput;
  if (!Array.isArray(enrichedHoldings)) {
    enrichedHoldings = await Promise.all(
      rawHoldings.map(async (h) => {
        const quote = await marketDataService.getQuote(h.symbol);
        const nativeCurrency = normalizeCurrency(quote.currency || h.nativeCurrency, h.symbol);
        const fxRateToUsd = getFxRateToUsd(nativeCurrency, h.symbol);
        const currentPrice = parseFloat(((Number(quote.price) || 0) * fxRateToUsd).toFixed(4));
        const investedCost = Number(h.shares || 0) * Number(h.averagePrice || 0);
        const currentValue = Number(h.shares || 0) * currentPrice;
        return {
          ...h,
          nativeCurrency,
          fxRateToUsd,
          currentPrice,
          investedCost: parseFloat(investedCost.toFixed(2)),
          currentValue: parseFloat(currentValue.toFixed(2)),
          unrealizedPnL: parseFloat((currentValue - investedCost).toFixed(2)),
          high52: quote.high52,
          low52: quote.low52
        };
      })
    );
  }

  let holdingsValue = 0;
  for (const h of enrichedHoldings) {
    const sym = String(h.symbol || '').toUpperCase();
    holdingsValue += Number(h.currentValue || 0);
    if (!catalogMap.has(sym)) {
      catalogMap.set(sym, marketDataService.getCatalogInfo(sym) || null);
    }
  }

  const totalNav = Math.max(0, cashBalance + holdingsValue);

  // Attribution buckets (Sector, Currency, Region)
  const sectorMap = {};
  const currencyMap = {};
  const regionMap = {};

  if (cashBalance > 0) {
    currencyMap['USD (Cash)'] = (currencyMap['USD (Cash)'] || 0) + cashBalance;
    regionMap['Cash Reserve'] = (regionMap['Cash Reserve'] || 0) + cashBalance;
  }

  let weightedBeta = 0;
  let weightedVarSum = 0;
  let hhiSum = 0;
  const holdingWeights = [];

  for (const h of enrichedHoldings) {
    const sym = String(h.symbol || '').toUpperCase();
    const val = Number(h.currentValue || 0);
    if (val <= 0 || totalNav <= 0) continue;

    const weight = val / totalNav;
    holdingWeights.push({ symbol: sym, weightPct: parseFloat((weight * 100).toFixed(1)), valueUsd: parseFloat(val.toFixed(2)) });

    const cat = catalogMap.get(sym);
    const { beta, annualVolPct } = estimateAssetRiskProfile(sym, cat, h);

    weightedBeta += weight * beta;
    // Portfolio variance with realistic 0.35 average cross-asset equity correlation
    weightedVarSum += Math.pow(weight * annualVolPct, 2);

    const sector = resolveSectorLabel(sym, cat);
    const region = resolveRegionLabel(sym, cat);
    const currency = normalizeCurrency(h.nativeCurrency || cat?.currency, sym);

    sectorMap[sector] = (sectorMap[sector] || 0) + val;
    regionMap[region] = (regionMap[region] || 0) + val;
    currencyMap[currency] = (currencyMap[currency] || 0) + val;
  }

  // Compute HHI across invested positions (0..10000 scale)
  if (holdingsValue > 0) {
    for (const h of enrichedHoldings) {
      const sharePct = (Number(h.currentValue || 0) / holdingsValue) * 100;
      hhiSum += sharePct * sharePct;
    }
  }

  // Approximate cross-asset covariance contribution (rho = 0.35)
  let crossCovTerm = 0;
  const riskItems = enrichedHoldings.map((h) => {
    const sym = String(h.symbol || '').toUpperCase();
    const w = totalNav > 0 ? Number(h.currentValue || 0) / totalNav : 0;
    const { annualVolPct } = estimateAssetRiskProfile(sym, catalogMap.get(sym), h);
    return { w, v: annualVolPct };
  });
  for (let i = 0; i < riskItems.length; i++) {
    for (let j = i + 1; j < riskItems.length; j++) {
      crossCovTerm += 2 * 0.35 * riskItems[i].w * riskItems[j].w * riskItems[i].v * riskItems[j].v;
    }
  }
  const portfolioVolPct = parseFloat(Math.sqrt(Math.max(0, weightedVarSum + crossCovTerm)).toFixed(1));

  // Build time-weighted unitized NAV trajectory (immune to external DEPOSIT/WITHDRAW cash flows)
  const baseline = 1000.0;
  let netFunded = baseline;
  let runningNav = baseline;
  let twrIndex = 1.0;
  const twrSeries = [1.0];
  const periodReturns = [];

  for (const tx of [...transactions].reverse()) {
    const t = String(tx.type || '').toUpperCase();
    if (t === 'DEPOSIT') {
      const amt = Number(tx.price || tx.amount || 0);
      netFunded += amt;
      runningNav += amt;
    } else if (t === 'WITHDRAW') {
      const amt = Number(tx.price || tx.amount || 0);
      netFunded = Math.max(1, netFunded - amt);
      runningNav = Math.max(0, runningNav - amt);
    } else if (t === 'SELL' && tx.realizedPnL !== null && tx.realizedPnL !== undefined) {
      const prev = Math.max(1, runningNav);
      const pnl = Number(tx.realizedPnL || 0);
      runningNav = Math.max(0.01, runningNav + pnl);
      const periodRet = pnl / prev;
      periodReturns.push(periodRet);
      twrIndex = Math.max(0.01, twrIndex * (1 + periodRet));
      twrSeries.push(twrIndex);
    }
  }
  if (runningNav > 0 && Number.isFinite(totalNav)) {
    const finalRet = (totalNav - runningNav) / Math.max(1, runningNav);
    twrSeries.push(Math.max(0.01, twrIndex * (1 + finalRet)));
  }

  let peak = 0;
  let maxDrawdownPct = 0;
  for (const v of twrSeries) {
    if (v > peak) peak = v;
    if (peak > 0) {
      const dd = ((v - peak) / peak) * 100;
      if (dd < maxDrawdownPct) maxDrawdownPct = dd;
    }
  }

  const netReturnPct = netFunded > 0 ? ((totalNav - netFunded) / netFunded) * 100 : 0;

  // Sharpe Ratio & Sortino Ratio (using realized portfolio volatility when deployed, or return series)
  const effectiveVolPct = portfolioVolPct > 0.5 ? portfolioVolPct : (holdingsValue > 0 ? 12.0 : 0);
  const sharpeRatio = effectiveVolPct > 0
    ? parseFloat(((netReturnPct - RISK_FREE_RATE_PCT) / effectiveVolPct).toFixed(2))
    : 0;

  // Downside deviation for Sortino (uses negative period returns if >= 2 closed exits, else scaled downside vol ~0.72 * vol)
  const negReturns = periodReturns.filter((r) => r < 0);
  const downsideVolPct = negReturns.length >= 2
    ? Math.sqrt(negReturns.reduce((s, r) => s + r * r, 0) / negReturns.length) * Math.sqrt(252) * 100
    : effectiveVolPct * 0.72;
  const sortinoRatio = downsideVolPct > 0.5
    ? parseFloat(((netReturnPct - RISK_FREE_RATE_PCT) / downsideVolPct).toFixed(2))
    : 0;

  holdingWeights.sort((a, b) => b.weightPct - a.weightPct);
  const topHoldingWeightPct = holdingWeights[0]?.weightPct || 0;
  const top3WeightPct = parseFloat(holdingWeights.slice(0, 3).reduce((s, h) => s + h.weightPct, 0).toFixed(1));
  const hhiIndex = Math.round(hhiSum);
  const concentrationLevel = holdingsValue <= 0
    ? 'All Cash'
    : hhiIndex >= 4000
      ? 'Concentrated'
      : hhiIndex >= 2200
        ? 'Moderate'
        : 'Diversified';

  const taxLots = buildFifoTaxReport(transactions, enrichedHoldings, catalogMap);
  const avgDividendYieldPct = holdingsValue > 0
    ? parseFloat(((taxLots.estAnnualDividendsUsd / holdingsValue) * 100).toFixed(2))
    : 0;

  return {
    generatedAt: new Date().toISOString(),
    riskMetrics: {
      portfolioBeta: parseFloat(weightedBeta.toFixed(2)),
      annualizedVolPct: portfolioVolPct,
      sharpeRatio,
      sortinoRatio,
      maxDrawdownPct: parseFloat(maxDrawdownPct.toFixed(2)),
      hhiIndex,
      concentrationLevel,
      topHoldingWeightPct,
      top3WeightPct,
      riskFreeRatePct: RISK_FREE_RATE_PCT,
      netReturnPct: parseFloat(netReturnPct.toFixed(2)),
      avgDividendYieldPct,
      methodology: 'Weighted asset betas & Parkinson 52-week range volatility (rho=0.35 cross-asset correlation, 4.25% Rf)'
    },
    attribution: {
      sectors: toSortedExposureArray(sectorMap, holdingsValue),
      currencies: toSortedExposureArray(currencyMap, totalNav),
      regions: toSortedExposureArray(regionMap, totalNav)
    },
    taxLots
  };
}

module.exports = {
  computePortfolioAnalytics
};
