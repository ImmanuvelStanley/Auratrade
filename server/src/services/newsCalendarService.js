const axios = require('axios');
const cacheService = require('./cacheService');

const CACHE_KEY = 'cache:news_calendar_hub:v1';
const CACHE_TTL_SEC = 300; // 5-minute shared cache

const YAHOO_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  Accept: 'application/json'
};

const BULLISH_TERMS = /\b(surge|surges|rally|rallies|jump|jumps|gain|gains|beat|beats|record|high|upgrade|upgrades|bullish|soar|soars|growth|strong|rebound|outperform|buyback|dividend hike)\b/i;
const BEARISH_TERMS = /\b(drop|drops|fall|falls|plunge|plunges|slump|slumps|miss|misses|downgrade|downgrades|bearish|crash|warn|warning|cut|cuts|loss|losses|decline|declines|selloff|recession|default|layoff)\b/i;

function classifyHeadlineSentiment(title = '') {
  const bull = BULLISH_TERMS.test(title);
  const bear = BEARISH_TERMS.test(title);
  if (bull && !bear) return 'Bullish';
  if (bear && !bull) return 'Bearish';
  return 'Neutral';
}

function classifyRegion(text = '', fallbackRegion = 'Global') {
  const s = String(text || '');
  if (/\b(nifty|sensex|nse|bse|rbi|india|mumbai|rupee|sebi|reliance|tcs|hdfc|infosys|icici)\b/i.test(s)) return 'India';
  if (/\b(gold|silver|bullion|crude|oil|opec|brent|wti|copper|commodit|comex|mcx)\b/i.test(s)) return 'Commodities';
  if (/\b(bitcoin|btc|ethereum|eth|crypto|solana|defi|stablecoin)\b/i.test(s)) return 'Crypto & FX';
  if (/\b(s&p|nasdaq|dow|nyse|fed|fomc|wall street|sec|treasury|us\s|apple|nvidia|microsoft|tesla|amazon|meta|alphabet)\b/i.test(s)) return 'US';
  return fallbackRegion;
}

function normalizeTicker(raw = '') {
  return String(raw || '').toUpperCase().replace(/[^A-Z0-9._^-]/g, '').slice(0, 14);
}

async function fetchYahooNewsBeat(query, defaultRegion, count = 8) {
  try {
    const res = await axios.get('https://query1.finance.yahoo.com/v1/finance/search', {
      params: { q: query, quotesCount: 0, newsCount: count, enableFuzzyQuery: false },
      headers: YAHOO_HEADERS,
      timeout: 3500
    });
    const list = Array.isArray(res.data?.news) ? res.data.news : [];
    return list
      .filter((n) => n && n.title && n.link)
      .map((n) => {
        const title = String(n.title).trim();
        const relatedTickers = Array.isArray(n.relatedTickers)
          ? n.relatedTickers.map(normalizeTicker).filter(Boolean).slice(0, 4)
          : [];
        const tsMs = n.providerPublishTime ? Number(n.providerPublishTime) * 1000 : Date.now();
        return {
          id: `yf_${n.uuid || Buffer.from(title).toString('base64').slice(0, 16)}`,
          title,
          publisher: n.publisher || 'Yahoo Finance',
          url: /^https?:\/\//i.test(String(n.link || '').trim()) ? String(n.link).trim() : '',
          publishedAt: new Date(tsMs).toISOString(),
          region: classifyRegion(`${title} ${relatedTickers.join(' ')}`, defaultRegion),
          sentiment: classifyHeadlineSentiment(title),
          tickers: relatedTickers,
          source: 'Yahoo Finance',
          isLive: true
        };
      });
  } catch {
    return [];
  }
}

async function fetchFinnhubGeneralNews() {
  const apiKey = String(process.env.FINNHUB_API_KEY || '').trim();
  if (!apiKey || apiKey.includes('your_')) return [];
  try {
    const res = await axios.get('https://finnhub.io/api/v1/news', {
      params: { category: 'general', token: apiKey },
      timeout: 3500
    });
    const list = Array.isArray(res.data) ? res.data : [];
    return list.slice(0, 14).filter((n) => n && n.headline && n.url).map((n) => {
      const title = String(n.headline).trim();
      const tickers = n.related
        ? String(n.related).split(',').map(normalizeTicker).filter(Boolean).slice(0, 4)
        : [];
      return {
        id: `fh_${n.id || Buffer.from(title).toString('base64').slice(0, 16)}`,
        title,
        summary: n.summary ? String(n.summary).slice(0, 220) : '',
        publisher: n.source || 'Finnhub Wire',
        url: /^https?:\/\//i.test(String(n.url || '').trim()) ? String(n.url).trim() : '',
        publishedAt: new Date((Number(n.datetime) || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
        region: classifyRegion(`${title} ${n.summary || ''}`, 'US'),
        sentiment: classifyHeadlineSentiment(title),
        tickers,
        source: 'Finnhub',
        isLive: true
      };
    });
  } catch {
    return [];
  }
}

async function fetchLiveMarketNews() {
  const results = await Promise.allSettled([
    fetchFinnhubGeneralNews(),
    fetchYahooNewsBeat('SPY', 'US', 7),
    fetchYahooNewsBeat('NVDA', 'US', 6),
    fetchYahooNewsBeat('^NSEI', 'India', 7),
    fetchYahooNewsBeat('INFY', 'India', 5),
    fetchYahooNewsBeat('GC=F', 'Commodities', 6),
    fetchYahooNewsBeat('CL=F', 'Commodities', 5),
    fetchYahooNewsBeat('BTC-USD', 'Crypto & FX', 6)
  ]);

  const seen = new Set();
  const merged = [];
  for (const r of results) {
    if (r.status !== 'fulfilled' || !Array.isArray(r.value)) continue;
    for (const item of r.value) {
      const key = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 64);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      merged.push(item);
    }
  }

  merged.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());

  if (merged.length > 0) {
    return { items: merged.slice(0, 32), isLive: true, source: 'Yahoo Finance & Finnhub Live Wire' };
  }

  // Honest offline/rate-limit fallback so UI never breaks
  const nowIso = new Date().toISOString();
  return {
    items: [
      {
        id: 'ref_news_1',
        title: 'Live external news wires are temporarily throttled — showing reference market brief.',
        publisher: 'AuraTrade Desk',
        url: 'https://finance.yahoo.com/',
        publishedAt: nowIso,
        region: 'Global',
        sentiment: 'Neutral',
        tickers: ['SPY', 'NIFTY50', 'GOLD'],
        source: 'Reference Fallback',
        isLive: false
      }
    ],
    isLive: false,
    source: 'Reference Fallback'
  };
}

function addDaysIso(offsetDays) {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

async function fetchEarningsCalendar() {
  const apiKey = String(process.env.FINNHUB_API_KEY || '').trim();
  const from = addDaysIso(-5);
  const to = addDaysIso(21);

  if (apiKey && !apiKey.includes('your_')) {
    try {
      const res = await axios.get('https://finnhub.io/api/v1/calendar/earnings', {
        params: { from, to, token: apiKey },
        timeout: 3500
      });
      const raw = Array.isArray(res.data?.earningsCalendar) ? res.data.earningsCalendar : [];
      const cleaned = raw
        .filter((e) => e && e.symbol && e.date)
        .sort((a, b) => (Number(b.revenueEstimate || 0) - Number(a.revenueEstimate || 0)) || String(a.date).localeCompare(String(b.date)))
        .slice(0, 24)
        .map((e) => {
          const parseOptNum = (v) => (v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : null);
          const est = parseOptNum(e.epsEstimate);
          const act = parseOptNum(e.epsActual);
          const surprisePct = est !== null && act !== null && est !== 0 ? Number((((act - est) / Math.abs(est)) * 100).toFixed(2)) : null;
          return {
            symbol: normalizeTicker(e.symbol),
            company: e.symbol,
            region: String(e.symbol).endsWith('.NS') ? 'India' : 'US',
            date: e.date,
            quarter: e.quarter ? `Q${e.quarter} ${e.year || ''}`.trim() : 'Quarterly',
            session: e.hour === 'bmo' ? 'Before Open' : e.hour === 'amc' ? 'After Close' : 'TBA',
            epsEstimate: est,
            epsActual: act,
            surprisePct,
            currency: String(e.symbol).endsWith('.NS') ? '₹' : '$',
            isLive: true
          };
        });
      if (cleaned.length >= 4) {
        return { items: cleaned, isLive: true, source: 'Finnhub Earnings Calendar' };
      }
    } catch {
      // Fall through to tracked reference earnings schedule
    }
  }

  // Reference earnings watchlist for global + NSE bellwethers when Finnhub key is unavailable
  const bellwethers = [
    { symbol: 'NVDA', company: 'NVIDIA Corporation', region: 'US', offset: 2, session: 'After Close', epsEstimate: 0.89, epsActual: null, currency: '$' },
    { symbol: 'AAPL', company: 'Apple Inc.', region: 'US', offset: 4, session: 'After Close', epsEstimate: 2.34, epsActual: null, currency: '$' },
    { symbol: 'MSFT', company: 'Microsoft Corporation', region: 'US', offset: 5, session: 'After Close', epsEstimate: 3.18, epsActual: null, currency: '$' },
    { symbol: 'RELIANCE.NS', company: 'Reliance Industries Ltd', region: 'India', offset: 6, session: 'After Close', epsEstimate: 28.40, epsActual: null, currency: '₹' },
    { symbol: 'TCS.NS', company: 'Tata Consultancy Services', region: 'India', offset: 7, session: 'After Close', epsEstimate: 34.15, epsActual: null, currency: '₹' },
    { symbol: 'GOOGL', company: 'Alphabet Inc.', region: 'US', offset: 8, session: 'After Close', epsEstimate: 2.12, epsActual: null, currency: '$' },
    { symbol: 'AMZN', company: 'Amazon.com Inc.', region: 'US', offset: 9, session: 'After Close', epsEstimate: 1.48, epsActual: null, currency: '$' },
    { symbol: 'HDFCBANK.NS', company: 'HDFC Bank Ltd', region: 'India', offset: 10, session: 'Before Open', epsEstimate: 22.80, epsActual: null, currency: '₹' },
    { symbol: 'META', company: 'Meta Platforms Inc.', region: 'US', offset: 11, session: 'After Close', epsEstimate: 6.15, epsActual: null, currency: '$' },
    { symbol: 'INFY.NS', company: 'Infosys Ltd', region: 'India', offset: 12, session: 'After Close', epsEstimate: 16.90, epsActual: null, currency: '₹' },
    { symbol: 'TSLA', company: 'Tesla Inc.', region: 'US', offset: 14, session: 'After Close', epsEstimate: 0.74, epsActual: null, currency: '$' },
    { symbol: 'JPM', company: 'JPMorgan Chase & Co.', region: 'US', offset: -2, session: 'Before Open', epsEstimate: 4.35, epsActual: 4.62, currency: '$' }
  ];

  const items = bellwethers.map((b) => {
    const surprisePct = b.epsActual !== null && b.epsEstimate
      ? Number((((b.epsActual - b.epsEstimate) / Math.abs(b.epsEstimate)) * 100).toFixed(2))
      : null;
    return {
      symbol: b.symbol,
      company: b.company,
      region: b.region,
      date: addDaysIso(b.offset),
      quarter: 'Upcoming Quarter',
      session: b.session,
      epsEstimate: b.epsEstimate,
      epsActual: b.epsActual,
      surprisePct,
      currency: b.currency,
      isLive: false
    };
  });

  return { items, isLive: false, source: 'Reference Earnings Watchlist' };
}

function buildMacroCalendar() {
  const events = [
    {
      id: 'macro_us_cpi',
      event: 'US Consumer Price Index (CPI YoY)',
      country: 'US',
      countryName: 'United States',
      date: addDaysIso(2),
      timeUtc: '13:30 UTC',
      impact: 'HIGH',
      forecast: '2.7%',
      previous: '2.6%',
      whyItMatters: 'Primary Federal Reserve inflation benchmark — drives US Treasury yields, USD/INR, Gold, and Nasdaq multiples.'
    },
    {
      id: 'macro_rbi_mpc',
      event: 'RBI Monetary Policy Committee (Repo Rate)',
      country: 'IN',
      countryName: 'India',
      date: addDaysIso(3),
      timeUtc: '04:30 UTC',
      impact: 'HIGH',
      forecast: '6.25%',
      previous: '6.50%',
      whyItMatters: 'Sets Indian banking liquidity, Bank Nifty trajectory, bond yields, and domestic credit growth.'
    },
    {
      id: 'macro_eia_crude',
      event: 'US EIA Weekly Crude Oil Inventories',
      country: 'US',
      countryName: 'United States',
      date: addDaysIso(4),
      timeUtc: '15:30 UTC',
      impact: 'MEDIUM',
      forecast: '-1.4M bbl',
      previous: '-2.1M bbl',
      whyItMatters: 'Direct catalyst for WTI/Brent crude, upstream oil majors, and Indian oil marketing companies.'
    },
    {
      id: 'macro_in_cpi',
      event: 'India Retail Inflation (CPI YoY)',
      country: 'IN',
      countryName: 'India',
      date: addDaysIso(5),
      timeUtc: '12:00 UTC',
      impact: 'HIGH',
      forecast: '5.15%',
      previous: '5.48%',
      whyItMatters: 'Determines RBI rate-cut headroom and foreign institutional (FII) flows into NSE equities.'
    },
    {
      id: 'macro_fomc_rate',
      event: 'Federal Reserve FOMC Rate Decision & Dot Plot',
      country: 'US',
      countryName: 'United States',
      date: addDaysIso(7),
      timeUtc: '19:00 UTC',
      impact: 'HIGH',
      forecast: '4.25%',
      previous: '4.50%',
      whyItMatters: 'Highest-impact global liquidity event — reprices S&P 500, Gold spot, DXY, and emerging markets.'
    },
    {
      id: 'macro_ecb_rate',
      event: 'ECB Deposit Facility Interest Rate Decision',
      country: 'EU',
      countryName: 'Eurozone',
      date: addDaysIso(9),
      timeUtc: '13:15 UTC',
      impact: 'HIGH',
      forecast: '2.75%',
      previous: '3.00%',
      whyItMatters: 'Key catalyst for DAX, CAC 40, EUR/USD, and European multinational exporters.'
    },
    {
      id: 'macro_us_nfp',
      event: 'US Non-Farm Payrolls & Unemployment Rate',
      country: 'US',
      countryName: 'United States',
      date: addDaysIso(11),
      timeUtc: '13:30 UTC',
      impact: 'HIGH',
      forecast: '+185K / 4.1%',
      previous: '+212K / 4.1%',
      whyItMatters: 'Defines US labor resilience and rate-cut pace across equities, Treasury yields, and Gold.'
    },
    {
      id: 'macro_boj_policy',
      event: 'Bank of Japan Monetary Policy Statement',
      country: 'JP',
      countryName: 'Japan',
      date: addDaysIso(14),
      timeUtc: '03:00 UTC',
      impact: 'MEDIUM',
      forecast: '0.50%',
      previous: '0.25%',
      whyItMatters: 'Impacts USD/JPY carry-trade positioning, Nikkei 225, and global risk appetite.'
    }
  ];

  return {
    items: events,
    isLive: false,
    source: 'Reference Global Macro Schedule'
  };
}

async function fetchSingleDividend(symbol, name, region) {
  try {
    const res = await axios.get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}`, {
      params: { range: '1y', interval: '1mo', events: 'div' },
      headers: YAHOO_HEADERS,
      timeout: 3000
    });
    const chart = res.data?.chart?.result?.[0];
    const meta = chart?.meta || {};
    const divMap = chart?.events?.dividends || {};
    const divs = Object.values(divMap)
      .filter((d) => d && d.amount && d.date)
      .sort((a, b) => b.date - a.date);
    if (!divs.length) return null;

    const latest = divs[0];
    const annualSum = divs.reduce((acc, d) => acc + Number(d.amount || 0), 0);
    const price = Number(meta.regularMarketPrice || 0);
    const yieldPct = price > 0 ? Number(((annualSum / price) * 100).toFixed(2)) : null;

    return {
      symbol,
      company: name,
      region,
      actionType: 'Dividend',
      exDate: new Date(latest.date * 1000).toISOString().slice(0, 10),
      amount: Number(Number(latest.amount).toFixed(2)),
      currency: meta.currency === 'INR' || symbol.endsWith('.NS') ? '₹' : '$',
      annualYieldPct: yieldPct,
      isLive: true
    };
  } catch {
    return null;
  }
}

async function fetchCorporateActions() {
  const dividendTargets = [
    { symbol: 'AAPL', name: 'Apple Inc.', region: 'US' },
    { symbol: 'MSFT', name: 'Microsoft Corp.', region: 'US' },
    { symbol: 'JNJ', name: 'Johnson & Johnson', region: 'US' },
    { symbol: 'XOM', name: 'Exxon Mobil Corp.', region: 'US' },
    { symbol: 'RELIANCE.NS', name: 'Reliance Industries', region: 'India' },
    { symbol: 'TCS.NS', name: 'Tata Consultancy Services', region: 'India' },
    { symbol: 'ITC.NS', name: 'ITC Limited', region: 'India' },
    { symbol: 'HDFCBANK.NS', name: 'HDFC Bank Ltd', region: 'India' }
  ];

  const settled = await Promise.allSettled(
    dividendTargets.map((t) => fetchSingleDividend(t.symbol, t.name, t.region))
  );
  const liveDividends = settled
    .filter((r) => r.status === 'fulfilled' && r.value)
    .map((r) => r.value)
    .sort((a, b) => String(b.exDate).localeCompare(String(a.exDate)));

  const ipoPipeline = [
    { name: 'National Stock Exchange (NSE India)', exchange: 'NSE / BSE', sector: 'Market Infrastructure', status: 'Pipeline Watch', estSize: '$2.5B+ Est.' },
    { name: 'Reliance Jio Platforms', exchange: 'NSE / BSE', sector: 'Telecom & Digital', status: 'Pipeline Watch', estSize: '$5.0B+ Est.' },
    { name: 'Stripe Inc.', exchange: 'NASDAQ / NYSE', sector: 'FinTech Payments', status: 'Pipeline Watch', estSize: '$65B+ Val.' },
    { name: 'Databricks Inc.', exchange: 'NASDAQ', sector: 'Enterprise AI & Data', status: 'Pipeline Watch', estSize: '$60B+ Val.' }
  ];

  return {
    dividends: liveDividends.length > 0 ? liveDividends : [
      { symbol: 'AAPL', company: 'Apple Inc.', region: 'US', actionType: 'Dividend', exDate: addDaysIso(-22), amount: 0.25, currency: '$', annualYieldPct: 0.44, isLive: false },
      { symbol: 'MSFT', company: 'Microsoft Corp.', region: 'US', actionType: 'Dividend', exDate: addDaysIso(-18), amount: 0.83, currency: '$', annualYieldPct: 0.78, isLive: false },
      { symbol: 'TCS.NS', company: 'Tata Consultancy Services', region: 'India', actionType: 'Dividend', exDate: addDaysIso(-14), amount: 10.0, currency: '₹', annualYieldPct: 1.45, isLive: false },
      { symbol: 'ITC.NS', company: 'ITC Limited', region: 'India', actionType: 'Dividend', exDate: addDaysIso(-30), amount: 7.5, currency: '₹', annualYieldPct: 3.15, isLive: false }
    ],
    ipos: ipoPipeline,
    dividendsLive: liveDividends.length > 0,
    source: liveDividends.length > 0 ? 'Yahoo Finance Dividends + Reference IPO Watch' : 'Reference Corporate Actions'
  };
}

async function getNewsAndCalendarHub({ forceRefresh = false } = {}) {
  if (!forceRefresh) {
    try {
      const cached = await cacheService.get(CACHE_KEY);
      if (cached) {
        return { ...JSON.parse(cached), cached: true };
      }
    } catch {}
  }

  const [newsRes, earningsRes, corpRes] = await Promise.all([
    fetchLiveMarketNews(),
    fetchEarningsCalendar(),
    fetchCorporateActions()
  ]);
  const macroRes = buildMacroCalendar();

  const payload = {
    updatedAt: new Date().toISOString(),
    news: newsRes.items,
    earnings: earningsRes.items,
    macroEvents: macroRes.items,
    corporateActions: {
      dividends: corpRes.dividends,
      ipos: corpRes.ipos
    },
    provenance: {
      news: { isLive: newsRes.isLive, source: newsRes.source },
      earnings: { isLive: earningsRes.isLive, source: earningsRes.source },
      macro: { isLive: macroRes.isLive, source: macroRes.source },
      corporateActions: { isLive: corpRes.dividendsLive, source: corpRes.source }
    }
  };

  try {
    await cacheService.set(CACHE_KEY, JSON.stringify(payload), 'EX', CACHE_TTL_SEC);
  } catch {}

  return { ...payload, cached: false };
}

module.exports = {
  getNewsAndCalendarHub
};
