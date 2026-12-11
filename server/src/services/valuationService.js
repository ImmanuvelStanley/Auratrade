const marketDataService = require('./marketDataService');
const companyIntelService = require('./companyIntelService');
const cacheService = require('./cacheService');
const { normalizeCurrency, getFxRateToUsd } = require('../utils/fxRates');

// Deterministic hash for stable fallback fundamentals when SEC EDGAR is unavailable
function stableSeed(str) {
  let h = 2166136261;
  const s = String(str || 'AAPL');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h) / 4294967295;
}

function getSectorMultiples(sector = '') {
  const s = String(sector || '').toLowerCase();
  if (/semiconductor|chip|ai|software|cloud|technology|saas/.test(s)) {
    return { grossMargin: 0.64, opMargin: 0.28, netMargin: 0.23, fcfConv: 0.96, revGrowth: 14.5, debtToEquity: 0.42, beta: 1.28, assetTurn: 0.72 };
  }
  if (/bank|financial|insurance|capital|payment/.test(s)) {
    return { grossMargin: 0.58, opMargin: 0.31, netMargin: 0.24, fcfConv: 0.85, revGrowth: 8.2, debtToEquity: 1.65, beta: 1.08, assetTurn: 0.22 };
  }
  if (/health|pharma|bio|medical/.test(s)) {
    return { grossMargin: 0.68, opMargin: 0.24, netMargin: 0.19, fcfConv: 0.92, revGrowth: 9.5, debtToEquity: 0.65, beta: 0.86, assetTurn: 0.56 };
  }
  if (/energy|oil|gas|mining|metal|commodity|bullion/.test(s)) {
    return { grossMargin: 0.36, opMargin: 0.19, netMargin: 0.13, fcfConv: 0.88, revGrowth: 5.5, debtToEquity: 0.52, beta: 1.05, assetTurn: 0.78 };
  }
  if (/retail|consumer|e-comm|beverage|food|staple/.test(s)) {
    return { grossMargin: 0.42, opMargin: 0.14, netMargin: 0.10, fcfConv: 0.90, revGrowth: 7.5, debtToEquity: 0.75, beta: 0.88, assetTurn: 1.15 };
  }
  if (/auto|ev|industrial|aerospace|defense/.test(s)) {
    return { grossMargin: 0.28, opMargin: 0.12, netMargin: 0.085, fcfConv: 0.78, revGrowth: 8.8, debtToEquity: 0.88, beta: 1.22, assetTurn: 0.84 };
  }
  return { grossMargin: 0.48, opMargin: 0.20, netMargin: 0.15, fcfConv: 0.88, revGrowth: 9.0, debtToEquity: 0.60, beta: 1.02, assetTurn: 0.75 };
}

function computeDcfPerShare({ ttmFcf, sharesOutstanding, netDebt, fcfGrowthPct, waccPct, terminalGrowthPct }) {
  const fcf0 = Number(ttmFcf) || 0;
  const shares = Math.max(1, Number(sharesOutstanding) || 1);
  const nd = Number(netDebt) || 0;
  const g = (Number(fcfGrowthPct) || 0) / 100;
  const wacc = Math.max(0.03, (Number(waccPct) || 9.5) / 100);
  const tg = Math.min(wacc - 0.005, Math.max(0.005, (Number(terminalGrowthPct) || 2.5) / 100));

  let pvFcf = 0;
  let projFcf = fcf0;
  const yearlyProjections = [];
  for (let yr = 1; yr <= 5; yr++) {
    projFcf = projFcf * (1 + g);
    const pv = projFcf / Math.pow(1 + wacc, yr);
    pvFcf += pv;
    yearlyProjections.push({
      year: yr,
      projectedFcf: Math.round(projFcf),
      presentValue: Math.round(pv)
    });
  }

  const terminalFcf = projFcf * (1 + tg);
  const terminalValue = terminalFcf / Math.max(0.005, wacc - tg);
  const pvTerminal = terminalValue / Math.pow(1 + wacc, 5);
  const enterpriseValue = pvFcf + pvTerminal;
  const equityValue = Math.max(0, enterpriseValue - nd);
  const intrinsicValuePerShare = equityValue / shares;

  return {
    intrinsicValuePerShare: parseFloat(intrinsicValuePerShare.toFixed(2)),
    enterpriseValue: Math.round(enterpriseValue),
    equityValue: Math.round(equityValue),
    pvFcf: Math.round(pvFcf),
    pvTerminal: Math.round(pvTerminal),
    pvFcfSharePct: enterpriseValue > 0 ? parseFloat(((pvFcf / enterpriseValue) * 100).toFixed(1)) : 0,
    pvTerminalSharePct: enterpriseValue > 0 ? parseFloat(((pvTerminal / enterpriseValue) * 100).toFixed(1)) : 0,
    yearlyProjections
  };
}

// Binary search Reverse-DCF: find 5Y FCF CAGR implied by current spotPrice
function solveImpliedFcfGrowth({ spotPrice, ttmFcf, sharesOutstanding, netDebt, waccPct, terminalGrowthPct }) {
  if (!Number.isFinite(spotPrice) || spotPrice <= 0 || !Number.isFinite(ttmFcf) || ttmFcf <= 0) return null;
  let lo = -30;
  let hi = 75;
  for (let i = 0; i < 36; i++) {
    const mid = (lo + hi) / 2;
    const est = computeDcfPerShare({
      ttmFcf,
      sharesOutstanding,
      netDebt,
      fcfGrowthPct: mid,
      waccPct,
      terminalGrowthPct
    }).intrinsicValuePerShare;
    if (est < spotPrice) lo = mid;
    else hi = mid;
  }
  return parseFloat(((lo + hi) / 2).toFixed(2));
}

async function getValuationAndStatements(symbolRaw) {
  const symbol = String(symbolRaw || 'AAPL').toUpperCase().trim();
  const cacheKey = `valuation-dcf:v1:${symbol}`;
  try {
    const cached = await cacheService.get(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch (_) {}

  const [quote, catalogInfo, intel] = await Promise.all([
    marketDataService.getQuote(symbol),
    Promise.resolve(marketDataService.getCatalogInfo(symbol)),
    companyIntelService.getCompanyIntel(symbol).catch(() => null)
  ]);

  const spotPrice = Number(quote?.price || catalogInfo?.price || 100);
  const currency = normalizeCurrency(quote?.currency || catalogInfo?.currency, symbol);
  const fxToUsd = getFxRateToUsd(currency, symbol);
  const sector = catalogInfo?.sector || quote?.sector || 'Technology';
  const name = quote?.name || catalogInfo?.name || symbol;
  const seed = stableSeed(symbol);
  const prof = getSectorMultiples(sector);

  // Resolve market cap in native currency (catalog marketCap is typically in USD Billions -> convert to native units)
  const rawMarketCapUsdB = Number(catalogInfo?.marketCap || quote?.marketCap || 0);
  const marketCapUsd = rawMarketCapUsdB > 1e6
    ? rawMarketCapUsdB
    : (rawMarketCapUsdB > 0 ? rawMarketCapUsdB * 1e9 : (50 + seed * 180) * 1e9);
  const marketCapNative = fxToUsd > 0 ? marketCapUsd / fxToUsd : marketCapUsd;
  const sharesOutstanding = Math.max(1e6, Math.round(marketCapNative / Math.max(0.01, spotPrice)));

  const peRatio = Number(catalogInfo?.peRatio || quote?.peRatio || 0) > 2
    ? Number(catalogInfo?.peRatio || quote?.peRatio)
    : parseFloat((18 + seed * 14).toFixed(1));
  const divYieldPct = Math.max(0, Number(catalogInfo?.dividendYield || quote?.dividendYield || 0));

  // Check if real SEC EDGAR annual rows exist
  const secAnnual = Array.isArray(intel?.financials?.annual) && intel.financials.annual.length >= 2
    ? intel.financials.annual
    : null;
  const isSecVerified = Boolean(secAnnual && currency === 'USD');

  // Construct 5-year standardized financial statements (FY21..FY25 or latest 5 years)
  const currentYear = Math.min(2025, new Date().getFullYear() - 1);
  const targetYears = [currentYear - 4, currentYear - 3, currentYear - 2, currentYear - 1, currentYear];

  const baseNetIncome = marketCapNative / Math.max(5, peRatio);
  const baseRevenue = baseNetIncome / Math.max(0.05, prof.netMargin);
  const baseRevGrowth = Math.max(3, Math.min(26, prof.revGrowth + (seed - 0.5) * 4));

  const secByYear = new Map();
  if (isSecVerified) {
    for (const row of secAnnual) {
      if (row.fiscalYear) secByYear.set(Number(row.fiscalYear), row);
    }
  }

  // Determine chronological 5-year list anchored to SEC latest year if available
  const latestSecYear = isSecVerified
    ? Math.max(...Array.from(secByYear.keys()))
    : currentYear;
  const years = [latestSecYear - 4, latestSecYear - 3, latestSecYear - 2, latestSecYear - 1, latestSecYear];

  // Anchor most recent known revenue/netIncome if SEC has partial years
  const latestSec = secByYear.get(latestSecYear) || null;
  const anchorRev = (latestSec?.revenue && latestSec.revenue > 0) ? latestSec.revenue : baseRevenue;
  const anchorNet = (latestSec?.netIncome && latestSec.netIncome > 0) ? latestSec.netIncome : baseNetIncome;
  const anchorOp = (latestSec?.operatingIncome && latestSec.operatingIncome > 0) ? latestSec.operatingIncome : anchorRev * prof.opMargin;
  const anchorAssets = (latestSec?.assets && latestSec.assets > 0) ? latestSec.assets : anchorRev / Math.max(0.15, prof.assetTurn);
  const anchorDebt = (latestSec?.longTermDebt !== null && latestSec?.longTermDebt !== undefined)
    ? latestSec.longTermDebt
    : anchorAssets * 0.24;

  const statements = years.map((fy, idx) => {
    const yrsBack = (years.length - 1) - idx;
    const secRow = secByYear.get(fy) || null;
    const growthFactor = Math.pow(1 + baseRevGrowth / 100, -yrsBack);
    const jitter = 1 + ((stableSeed(`${symbol}_${fy}`) - 0.5) * 0.05);

    const revenue = Math.round(secRow?.revenue > 0 ? secRow.revenue : anchorRev * growthFactor * jitter);
    const grossProfit = Math.round(revenue * Math.min(0.88, Math.max(0.18, prof.grossMargin + (idx - 2) * 0.004)));
    const operatingIncome = Math.round(
      secRow?.operatingIncome !== null && secRow?.operatingIncome !== undefined
        ? secRow.operatingIncome
        : (secRow ? revenue * (anchorOp / Math.max(1, anchorRev)) : anchorOp * growthFactor * jitter)
    );
    const netIncome = Math.round(
      secRow?.netIncome !== null && secRow?.netIncome !== undefined
        ? secRow.netIncome
        : anchorNet * growthFactor * jitter
    );
    const epsDiluted = secRow?.epsDiluted !== null && secRow?.epsDiluted !== undefined
      ? parseFloat(Number(secRow.epsDiluted).toFixed(2))
      : parseFloat((netIncome / Math.max(1, sharesOutstanding)).toFixed(2));

    const totalAssets = Math.round(
      secRow?.assets > 0 ? secRow.assets : anchorAssets * Math.pow(1 + (baseRevGrowth * 0.72) / 100, -yrsBack)
    );
    const totalDebt = Math.round(
      secRow?.longTermDebt !== null && secRow?.longTermDebt !== undefined
        ? secRow.longTermDebt
        : anchorDebt * Math.pow(1.03, -yrsBack)
    );
    const cashAndEquivalents = Math.round(totalAssets * (0.12 + seed * 0.10));
    const shareholdersEquity = Math.max(Math.round(totalAssets * 0.35), Math.round(totalAssets - totalDebt * 1.45));

    const operatingCashFlow = Math.round(Math.max(netIncome * 1.12, operatingIncome * 0.92));
    const capex = Math.round(Math.max(revenue * 0.035, operatingCashFlow * (1 - prof.fcfConv + 0.14)));
    const freeCashFlow = Math.round(operatingCashFlow - capex);
    const dividendsPaid = divYieldPct > 0 ? Math.round(marketCapNative * (divYieldPct / 100) * Math.pow(1.05, -yrsBack)) : 0;

    return {
      yr: `FY${String(fy).slice(-2)}`,
      fiscalYear: fy,
      source: secRow ? 'SEC EDGAR 10-K' : 'Modeled',
      income: {
        revenue,
        grossProfit,
        operatingIncome,
        operatingMarginPct: revenue > 0 ? parseFloat(((operatingIncome / revenue) * 100).toFixed(1)) : 0,
        netIncome,
        netMarginPct: revenue > 0 ? parseFloat(((netIncome / revenue) * 100).toFixed(1)) : 0,
        epsDiluted
      },
      balance: {
        cashAndEquivalents,
        totalAssets,
        totalDebt,
        netDebt: totalDebt - cashAndEquivalents,
        shareholdersEquity,
        debtToEquity: shareholdersEquity > 0 ? parseFloat((totalDebt / shareholdersEquity).toFixed(2)) : 0
      },
      cashFlow: {
        operatingCashFlow,
        capex,
        freeCashFlow,
        fcfMarginPct: revenue > 0 ? parseFloat(((freeCashFlow / revenue) * 100).toFixed(1)) : 0,
        dividendsPaid
      }
    };
  });

  // Attach YoY Revenue & FCF growth %
  for (let i = 0; i < statements.length; i++) {
    if (i === 0) {
      statements[i].income.revGrowthPct = null;
      statements[i].cashFlow.fcfGrowthPct = null;
    } else {
      const prevRev = statements[i - 1].income.revenue;
      const curRev = statements[i].income.revenue;
      statements[i].income.revGrowthPct = prevRev > 0 ? parseFloat((((curRev - prevRev) / prevRev) * 100).toFixed(1)) : null;

      const prevFcf = statements[i - 1].cashFlow.freeCashFlow;
      const curFcf = statements[i].cashFlow.freeCashFlow;
      statements[i].cashFlow.fcfGrowthPct = prevFcf > 0 ? parseFloat((((curFcf - prevFcf) / prevFcf) * 100).toFixed(1)) : null;
    }
  }

  const latest = statements[statements.length - 1];
  const ttmFcf = Math.max(Math.round(marketCapNative * 0.025), latest.cashFlow.freeCashFlow);
  const netDebt = latest.balance.netDebt;
  const riskFreePct = currency === 'INR' ? 6.8 : 4.25;
  const equityRiskPremiumPct = currency === 'INR' ? 5.2 : 4.75;
  const waccPct = parseFloat(Math.min(14.5, Math.max(7.2, riskFreePct + prof.beta * equityRiskPremiumPct * 0.85)).toFixed(2));
  const terminalGrowthPct = currency === 'INR' ? 4.0 : 2.5;
  const defaultFcfGrowthPct = parseFloat(Math.min(24, Math.max(4, baseRevGrowth)).toFixed(1));

  const dcfDefaults = {
    spotPrice: parseFloat(spotPrice.toFixed(2)),
    currency,
    marketCap: Math.round(marketCapNative),
    sharesOutstanding,
    ttmFcf,
    ttmRevenue: latest.income.revenue,
    netDebt,
    cashAndEquivalents: latest.balance.cashAndEquivalents,
    totalDebt: latest.balance.totalDebt,
    fcfGrowthPct: defaultFcfGrowthPct,
    waccPct,
    terminalGrowthPct,
    marginOfSafetyPct: 15,
    beta: prof.beta
  };

  const baseDcf = computeDcfPerShare(dcfDefaults);
  const impliedFcfGrowthPct = solveImpliedFcfGrowth({
    spotPrice,
    ttmFcf,
    sharesOutstanding,
    netDebt,
    waccPct,
    terminalGrowthPct
  });
  const upsidePct = spotPrice > 0 ? parseFloat((((baseDcf.intrinsicValuePerShare - spotPrice) / spotPrice) * 100).toFixed(1)) : 0;

  // 5x5 Sensitivity Matrix (WACC rows x FCF Growth cols)
  const waccSteps = [-1.0, -0.5, 0, 0.5, 1.0].map((d) => parseFloat(Math.max(5.5, waccPct + d).toFixed(2)));
  const growthSteps = [-4, -2, 0, 2, 4].map((d) => parseFloat((defaultFcfGrowthPct + d).toFixed(1)));
  const sensitivityMatrix = waccSteps.map((w) => ({
    waccPct: w,
    values: growthSteps.map((g) => {
      const val = computeDcfPerShare({
        ttmFcf,
        sharesOutstanding,
        netDebt,
        fcfGrowthPct: g,
        waccPct: w,
        terminalGrowthPct
      }).intrinsicValuePerShare;
      return {
        growthPct: g,
        intrinsicPrice: val,
        upsidePct: spotPrice > 0 ? parseFloat((((val - spotPrice) / spotPrice) * 100).toFixed(1)) : 0
      };
    })
  }));

  const provenance = isSecVerified
    ? {
        badge: 'SEC EDGAR 10-K XBRL + DCF Model',
        source: `SEC EDGAR XBRL (${intel.financials.cik}) for reported Income/Balance anchors + standardized FCF & DCF model`,
        secYearsCount: secByYear.size,
        isLiveSec: true
      }
    : {
        badge: 'Catalog Fundamental Model (Estimated)',
        source: `Derived from live market capitalization, P/E (${peRatio}x), and ${sector} sector operating benchmarks`,
        secYearsCount: 0,
        isLiveSec: false
      };

  const payload = {
    symbol,
    name,
    sector,
    currency,
    spotPrice: parseFloat(spotPrice.toFixed(2)),
    peRatio,
    dividendYieldPct: divYieldPct,
    provenance,
    dcfDefaults,
    dcfSummary: {
      ...baseDcf,
      upsidePct,
      mosBuyPrice: parseFloat((baseDcf.intrinsicValuePerShare * 0.85).toFixed(2)),
      impliedFcfGrowthPct,
      verdict: upsidePct >= 15 ? 'UNDERVALUED' : upsidePct <= -15 ? 'OVERVALUED' : 'FAIRLY VALUED'
    },
    sensitivity: {
      waccSteps,
      growthSteps,
      matrix: sensitivityMatrix
    },
    statements,
    generatedAt: new Date().toISOString()
  };

  try {
    await cacheService.set(cacheKey, JSON.stringify(payload), 'EX', 600);
  } catch (_) {}
  return payload;
}

module.exports = {
  getValuationAndStatements,
  computeDcfPerShare,
  solveImpliedFcfGrowth
};
