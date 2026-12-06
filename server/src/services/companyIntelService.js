const axios = require('axios');
const cacheService = require('./cacheService');
const marketFeedManager = require('./marketFeedManager');

// Fast-path SEC EDGAR 10-digit CIK map for flagship US-listed equities
const US_TICKER_CIK_MAP = {
  AAPL: '0000320193',
  MSFT: '0000789019',
  NVDA: '0001045810',
  GOOGL: '0001652044',
  GOOG: '0001652044',
  AMZN: '0001018724',
  META: '0001326801',
  TSLA: '0001318605',
  'BRK-B': '0001067983',
  'BRK.B': '0001067983',
  JPM: '0000019617',
  V: '0001403161',
  WMT: '0000104169',
  MA: '0001141391',
  LLY: '0000059478',
  UNH: '0000731766',
  XOM: '0000034088',
  JNJ: '0000200406',
  AVGO: '0001730168',
  ORCL: '0001341439',
  PG: '0000080424',
  HD: '0000354950',
  COST: '0000909832',
  NFLX: '0001065280',
  AMD: '0000002488',
  INTC: '0000050863',
  CRM: '0001108524',
  ADBE: '0000796343',
  CSCO: '0000858877',
  PEP: '0000077476',
  KO: '0000021344',
  ABBV: '0001551152',
  MRK: '0000310158',
  BAC: '0000070858',
  GS: '0000886982',
  DIS: '0001744489',
  QCOM: '0000804328',
  IBM: '0000051143',
  TXN: '0000097476',
  BA: '0000012927',
  CAT: '0000018230',
  CVX: '0000093410',
  PFE: '0000078003',
  PLTR: '0001321655',
  COIN: '0001679788',
  PYPL: '0001633917',
  UBER: '0001543151',
  NOW: '0001373715',
  PANW: '0001327567',
  SNOW: '0001640147',
  MCD: '0000063908',
  NKE: '0000320187',
  SBUX: '0000829224',
  GE: '0000040545',
  AMGN: '0000318154',
  HON: '0000773840',
  UNP: '0000100885',
  LOW: '0000060667',
  MS: '0000895421',
  BLK: '0001364742',
  SPGI: '0000064040',
  TMO: '0000097745',
  ISRG: '0001035267',
  MU: '0000723125',
  LRCX: '0000707549',
  AMAT: '0000006951',
  KLAC: '0000319201',
  MRVL: '0001835632'
};

const NSE_PLAIN_TO_YAHOO = new Set([
  'RELIANCE', 'TCS', 'HDFCBANK', 'INFY', 'ICICIBANK', 'BHARTIARTL',
  'SBIN', 'LT', 'ITC', 'HINDUNILVR', 'BAJFINANCE', 'KOTAKBANK',
  'AXISBANK', 'WIPRO', 'HCLTECH', 'SUNPHARMA', 'TATAMOTORS', 'TATASTEEL',
  'ASIANPAINT', 'MARUTI', 'TITAN', 'NTPC', 'ONGC', 'POWERGRID', 'ADANIENT', 'ULTRACEMCO'
]);

function resolveYahooSymbol(symbol) {
  const sym = String(symbol || '').toUpperCase().trim();
  if (!sym) return 'AAPL';
  if (sym === 'GOLD') return 'GC=F';
  if (sym === 'SILVER') return 'SI=F';
  if (sym === 'CRUDEOIL') return 'CL=F';
  if (sym === 'BRENT') return 'BZ=F';
  if (NSE_PLAIN_TO_YAHOO.has(sym)) return `${sym}.NS`;
  return sym;
}

function classifyHeadlineImpact(headline = '') {
  const h = String(headline).toLowerCase();
  if (/surge|soar|beat|record|rally|upgrade|bullish|jumps|growth|profit rises|outperform|buyback|dividend hike/.test(h)) return 'BULLISH';
  if (/drop|fall|miss|cut|downgrade|bearish|plunge|lawsuit|probe|recall|slump|loss|warning|layoff/.test(h)) return 'BEARISH';
  return 'NEUTRAL';
}

function extractAnnualConcept(usGaap, conceptNames, unitKey = 'USD') {
  const byFy = new Map();
  for (const name of conceptNames) {
    const entries = usGaap?.[name]?.units?.[unitKey];
    if (!Array.isArray(entries)) continue;
    for (const item of entries) {
      if (!item || !item.end || typeof item.val !== 'number') continue;
      const form = String(item.form || '').toUpperCase();
      if (form !== '10-K' && form !== '10-K/A' && form !== '20-F') continue;
      // For duration metrics (income statement), ignore single-quarter slices (< 300 days)
      if (item.start && item.end) {
        const days = (new Date(item.end) - new Date(item.start)) / 86400000;
        if (days < 300 || days > 400) continue;
      }
      const fy = Number(item.fy) || Number(String(item.end).slice(0, 4));
      if (!fy || fy < 2019 || fy > 2030) continue;
      const prev = byFy.get(fy);
      if (!prev || String(item.filed || '') >= String(prev.filed || '')) {
        byFy.set(fy, { fy, val: item.val, end: item.end, filed: item.filed || '' });
      }
    }
    if (byFy.size >= 3) break;
  }
  return byFy;
}

async function fetchSecEdgarFinancials(symbol) {
  const sym = String(symbol || '').toUpperCase().trim();
  const cik = US_TICKER_CIK_MAP[sym];
  if (!cik) return null;

  const cacheKey = `sec-edgar:v1:${cik}`;
  try {
    const cached = await cacheService.get(cacheKey);
    if (cached) return JSON.parse(cached);
  } catch (_) {}

  try {
    const res = await axios.get(`https://data.sec.gov/api/xbrl/companyfacts/CIK${cik}.json`, {
      timeout: 3500,
      headers: {
        'User-Agent': 'AuraTrade/1.0 (contact@auratrade.in)',
        Accept: 'application/json'
      }
    });
    const usGaap = res.data?.facts?.['us-gaap'];
    if (!usGaap) return null;

    const revMap = extractAnnualConcept(usGaap, [
      'RevenueFromContractWithCustomerExcludingAssessedTax',
      'Revenues',
      'SalesRevenueNet',
      'RevenueFromContractWithCustomerIncludingAssessedTax'
    ]);
    const opMap = extractAnnualConcept(usGaap, ['OperatingIncomeLoss']);
    const netMap = extractAnnualConcept(usGaap, ['NetIncomeLoss', 'ProfitLoss']);
    const assetsMap = extractAnnualConcept(usGaap, ['Assets']);
    const debtMap = extractAnnualConcept(usGaap, ['LongTermDebtNoncurrent', 'LongTermDebt']);
    const epsMap = extractAnnualConcept(usGaap, ['EarningsPerShareDiluted'], 'USD/shares');

    const allYears = Array.from(new Set([
      ...revMap.keys(),
      ...netMap.keys(),
      ...assetsMap.keys()
    ])).sort((a, b) => a - b).slice(-4);

    if (allYears.length === 0) return null;

    const annual = allYears.map((fy) => {
      const revenue = revMap.get(fy)?.val ?? null;
      const operatingIncome = opMap.get(fy)?.val ?? null;
      const netIncome = netMap.get(fy)?.val ?? null;
      const assets = assetsMap.get(fy)?.val ?? null;
      const longTermDebt = debtMap.get(fy)?.val ?? null;
      const epsDiluted = epsMap.get(fy)?.val ?? null;
      const periodEnd = revMap.get(fy)?.end || netMap.get(fy)?.end || assetsMap.get(fy)?.end || `${fy}-12-31`;
      return {
        yr: `FY${String(fy).slice(-2)}`,
        fiscalYear: fy,
        periodEnd,
        revenue,
        operatingIncome,
        netIncome,
        assets,
        longTermDebt,
        epsDiluted
      };
    });

    const result = {
      source: 'SEC EDGAR 10-K (XBRL)',
      cik,
      entityName: res.data?.entityName || sym,
      annual
    };
    try {
      await cacheService.set(cacheKey, JSON.stringify(result), 'EX', 86400);
    } catch (_) {}
    return result;
  } catch (_) {
    return null;
  }
}

async function fetchYahooNewsAndDividends(symbol) {
  const ySym = resolveYahooSymbol(symbol);
  const http = axios.create({
    timeout: 3200,
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; AuraTradeBot/1.0)' }
  });

  const [newsRes, divRes] = await Promise.allSettled([
    http.get(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(ySym)}&newsCount=8&quotesCount=1`),
    http.get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ySym)}?range=2y&interval=1mo&events=div`)
  ]);

  const news = [];
  if (newsRes.status === 'fulfilled' && Array.isArray(newsRes.value.data?.news)) {
    for (const n of newsRes.value.data.news.slice(0, 8)) {
      if (!n?.title) continue;
      news.push({
        id: n.uuid || `yh_${n.providerPublishTime || Date.now()}`,
        headline: n.title,
        title: n.title,
        source: n.publisher || 'Yahoo Finance',
        url: n.link || null,
        publishedAt: n.providerPublishTime ? new Date(n.providerPublishTime * 1000).toISOString() : null,
        summary: '',
        impact: classifyHeadlineImpact(n.title)
      });
    }
  }

  let dividends = [];
  let divCurrency = 'USD';
  if (divRes.status === 'fulfilled') {
    const result = divRes.value.data?.chart?.result?.[0];
    divCurrency = result?.meta?.currency || 'USD';
    const rawDivs = result?.events?.dividends;
    if (rawDivs && typeof rawDivs === 'object') {
      dividends = Object.values(rawDivs)
        .filter((d) => d && typeof d.amount === 'number' && d.date)
        .sort((a, b) => b.date - a.date)
        .slice(0, 6)
        .map((d) => ({
          exDate: new Date(d.date * 1000).toISOString().slice(0, 10),
          amount: parseFloat(d.amount.toFixed(4)),
          currency: divCurrency
        }));
    }
  }

  return { news, dividends };
}

async function getCompanyIntel(symbolRaw) {
  const symbol = String(symbolRaw || 'AAPL').toUpperCase().trim();
  const cacheKey = `company-intel:v2:${symbol}`;
  try {
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return { symbol, cached: true, ...JSON.parse(cached) };
    }
  } catch (_) {}

  const fhKey = (marketFeedManager.configState?.finnhubApiKey || process.env.FINNHUB_API_KEY || '').trim();
  const isPlainUsTicker = /^[A-Z]{1,5}(?:-[A-Z])?$/.test(symbol) && !NSE_PLAIN_TO_YAHOO.has(symbol);
  const http = axios.create({ timeout: 3200 });

  const today = new Date().toISOString().slice(0, 10);
  const from30d = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const to120d = new Date(Date.now() + 120 * 86400000).toISOString().slice(0, 10);

  const tasks = [
    fetchYahooNewsAndDividends(symbol),
    fetchSecEdgarFinancials(symbol)
  ];

  if (fhKey && isPlainUsTicker) {
    tasks.push(
      http.get(`https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(symbol)}&from=${from30d}&to=${today}&token=${encodeURIComponent(fhKey)}`),
      http.get(`https://finnhub.io/api/v1/calendar/earnings?symbol=${encodeURIComponent(symbol)}&from=${from30d}&to=${to120d}&token=${encodeURIComponent(fhKey)}`),
      http.get(`https://finnhub.io/api/v1/stock/recommendation?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(fhKey)}`),
      http.get(`https://finnhub.io/api/v1/stock/price-target?symbol=${encodeURIComponent(symbol)}&token=${encodeURIComponent(fhKey)}`)
    );
  }

  const settled = await Promise.allSettled(tasks);
  const yahooBundle = settled[0]?.status === 'fulfilled' ? settled[0].value : { news: [], dividends: [] };
  const secFinancials = settled[1]?.status === 'fulfilled' ? settled[1].value : null;

  const fhNewsRes = settled[2];
  const fhEarnRes = settled[3];
  const fhRecRes = settled[4];
  const fhTargetRes = settled[5];

  const fhNews = fhNewsRes?.status === 'fulfilled' && Array.isArray(fhNewsRes.value.data)
    ? fhNewsRes.value.data.slice(0, 10).filter((n) => n?.headline).map((n) => ({
        id: `fh_${n.id || n.datetime}`,
        headline: n.headline,
        title: n.headline,
        source: n.source || 'Finnhub',
        url: n.url || null,
        publishedAt: n.datetime ? new Date(n.datetime * 1000).toISOString() : null,
        summary: n.summary || '',
        impact: classifyHeadlineImpact(n.headline)
      }))
    : [];

  // Merge Finnhub + Yahoo Finance news (deduplicated by normalized headline)
  const seenHeadlines = new Set();
  const mergedNews = [];
  for (const item of [...fhNews, ...(yahooBundle.news || [])]) {
    const key = String(item.headline || '').toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 60);
    if (!key || seenHeadlines.has(key)) continue;
    seenHeadlines.add(key);
    mergedNews.push(item);
    if (mergedNews.length >= 10) break;
  }

  const earnings = fhEarnRes?.status === 'fulfilled' && Array.isArray(fhEarnRes.value.data?.earningsCalendar)
    ? fhEarnRes.value.data.earningsCalendar.slice(0, 5).map((e) => ({
        date: e.date,
        quarter: e.quarter,
        year: e.year,
        hour: e.hour || null,
        epsEstimate: e.epsEstimate ?? null,
        epsActual: e.epsActual ?? null,
        revenueEstimate: e.revenueEstimate ?? null,
        revenueActual: e.revenueActual ?? null
      }))
    : [];

  let consensus = null;
  if (fhRecRes?.status === 'fulfilled' && Array.isArray(fhRecRes.value.data) && fhRecRes.value.data.length > 0) {
    const latest = fhRecRes.value.data[0];
    const strongBuy = Number(latest.strongBuy) || 0;
    const buy = Number(latest.buy) || 0;
    const hold = Number(latest.hold) || 0;
    const sell = Number(latest.sell) || 0;
    const strongSell = Number(latest.strongSell) || 0;
    const total = strongBuy + buy + hold + sell + strongSell;
    if (total > 0) {
      const score = (strongBuy * 5 + buy * 4 + hold * 3 + sell * 2 + strongSell * 1) / total;
      const rating = score >= 4.25 ? 'STRONG BUY' : score >= 3.5 ? 'BUY' : score >= 2.5 ? 'HOLD' : score >= 1.75 ? 'SELL' : 'STRONG SELL';
      consensus = {
        period: latest.period || null,
        strongBuy,
        buy,
        hold,
        sell,
        strongSell,
        totalAnalysts: total,
        rating
      };
    }
  }

  let priceTarget = null;
  if (fhTargetRes?.status === 'fulfilled' && fhTargetRes.value.data && Number(fhTargetRes.value.data.targetMean) > 0) {
    const pt = fhTargetRes.value.data;
    priceTarget = {
      targetHigh: Number(pt.targetHigh) || null,
      targetLow: Number(pt.targetLow) || null,
      targetMean: Number(pt.targetMean) || null,
      targetMedian: Number(pt.targetMedian) || null,
      lastUpdated: pt.lastUpdated || null
    };
  }

  const sourcesUsed = [];
  if (fhNews.length > 0 || earnings.length > 0 || consensus || priceTarget) sourcesUsed.push('Finnhub');
  if ((yahooBundle.news || []).length > 0 || (yahooBundle.dividends || []).length > 0) sourcesUsed.push('Yahoo Finance');
  if (secFinancials) sourcesUsed.push('SEC EDGAR');

  const payload = {
    configured: Boolean(fhKey || sourcesUsed.length > 0),
    finnhubConfigured: Boolean(fhKey),
    source: sourcesUsed.length > 0 ? sourcesUsed.join(' + ') : null,
    asOf: new Date().toISOString(),
    news: mergedNews,
    earnings,
    dividends: yahooBundle.dividends || [],
    consensus,
    priceTarget,
    secFinancials
  };

  try {
    await cacheService.set(cacheKey, JSON.stringify(payload), 'EX', 1800);
  } catch (_) {}

  return { symbol, cached: false, ...payload };
}

module.exports = {
  getCompanyIntel,
  fetchSecEdgarFinancials,
  US_TICKER_CIK_MAP
};
