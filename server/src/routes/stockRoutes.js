const express = require('express');
const router = express.Router();
const marketDataService = require('../services/marketDataService');
const cacheService = require('../services/cacheService');
const config = require('../config');

// Root API index for stock endpoints
router.get('/', (req, res) => {
  res.json({
    success: true,
    service: 'AuraTrade Market Data API',
    endpoints: [
      '/api/stocks/search',
      '/api/stocks/all-markets',
      '/api/stocks/indices',
      '/api/stocks/nse-india',
      '/api/stocks/global-indices',
      '/api/stocks/precious-metals',
      '/api/stocks/auto-predictor',
      '/api/stocks/quote/:symbol',
      '/api/stocks/history/:symbol',
      '/api/stocks/prediction/:symbol'
    ]
  });
});

// Search stocks by symbol or company name with automatic background global asset ingestion
router.get('/search', async (req, res) => {
  try {
    const rawQuery = (req.query.q || '').trim();
    if (!rawQuery) {
      return res.json({ success: true, data: [] });
    }

    let results = marketDataService.searchSymbols(rawQuery);
    const qUpper = rawQuery.toUpperCase();

    // If no exact match in catalog and query looks like a valid global ticker symbol (e.g. ARM, RACE, SPOT, PLTR, 7203.T, SHEL.L)
    const hasExactMatch = results.some(r => r.symbol === qUpper && r.sector !== 'Global Market');
    if (!hasExactMatch && /^[A-Z0-9.\-]{1,12}$/i.test(rawQuery)) {
      try {
        const liveAsset = await marketDataService.fetchGlobalTickerOnDemand(qUpper);
        if (liveAsset && liveAsset.symbol) {
          results = [
            {
              symbol: liveAsset.symbol,
              name: liveAsset.name,
              sector: liveAsset.sector,
              price: liveAsset.price,
              country: liveAsset.country,
              countryFlag: liveAsset.countryFlag,
              change: liveAsset.change,
              changePercent: liveAsset.changePercent,
              currency: liveAsset.currency
            },
            ...results.filter(r => r.symbol !== liveAsset.symbol && r.sector !== 'Global Market')
          ];
        }
      } catch (e) {
        // Fallback gracefully to catalog search results if not found on global exchanges
      }
    }

    res.json({ success: true, data: results.slice(0, 10) });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get single stock quote
router.get('/quote/:symbol', async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase().trim();
    const cacheKey = `price:${symbol}`;

    // Register symbol in active_symbols so IngestionWorker continuously streams live updates
    await cacheService.sadd('active_symbols', symbol);

    // Check hot cache
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return res.json({ success: true, data: JSON.parse(cached), cached: true });
    }

    const quote = await marketDataService.getQuote(symbol);
    await cacheService.set(cacheKey, JSON.stringify(quote), 'EX', config.cacheTtlSec);

    res.json({ success: true, data: quote, cached: false });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get historical candle data for charts (1D, 1W, 1M, 1Y, 5Y, 10Y)
router.get('/history/:symbol', async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase().trim();
    const range = req.query.range || '1D';

    const candles = await marketDataService.getHistoricalCandles(symbol, range);
    res.json({ success: true, symbol, range, candles });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

const predictionService = require('../services/predictionService');

// Ultra-fast live ticks batch stream for Serverless and high-frequency real-time updates
router.get('/live-ticks', async (req, res) => {
  try {
    const rawSymbols = req.query.symbols;
    let symbols = [];
    if (rawSymbols && typeof rawSymbols === 'string') {
      symbols = rawSymbols.split(',').map(s => s.trim().toUpperCase()).filter(Boolean);
    }
    const ticks = await marketDataService.getLiveTicksBatch(symbols);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.json({ success: true, timestamp: Date.now(), ticks });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get market indices ribbon (Enhanced multi-market ticker tape)
router.get('/indices', async (req, res) => {
  try {
    const indices = await marketDataService.getIndicesRibbon();
    res.json({ success: true, data: indices });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get Investing.com-style Global Major Indices (Americas, Europe/EMEA, Asia-Pacific)
router.get('/global-indices', async (req, res) => {
  try {
    const region = req.query.region || 'major';
    const data = await marketDataService.getGlobalIndices(region);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get Precious Metals Live Market Data (Spot Gold, Silver, MCX, 24K/22K Jewellery Rates, Ratio, ETFs)
router.get('/precious-metals', async (req, res) => {
  try {
    const data = await marketDataService.getPreciousMetalsData();
    res.setHeader('Cache-Control', 'no-cache');
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get NSE India Live Market Portal Data (Nifty 50, Bank Nifty, Advances/Declines, Gainers/Losers)
router.get('/nse-india', async (req, res) => {
  try {
    const data = await marketDataService.getNSEIndiaMarketData();
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get predictive analytics, technical signals, and future valuation forecast
router.get('/prediction/:symbol', async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase().trim();
    const prediction = await predictionService.generatePrediction(symbol);
    res.json({ success: true, data: prediction });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Auto Predictor: Scan all market assets and match the best asset to user's expected return, risk & horizon
router.get('/auto-predictor', async (req, res) => {
  try {
    const riskMode = req.query.riskMode || 'balanced';
    const limit = parseInt(req.query.limit, 10) || 6;
    const horizon = req.query.horizon || '30d';
    const targetReturn = req.query.targetReturn !== undefined ? parseFloat(req.query.targetReturn) : undefined;
    const maxRisk = req.query.maxRisk !== undefined ? parseFloat(req.query.maxRisk) : undefined;
    const region = req.query.region || 'all';
    const sector = req.query.sector || 'all';
    const budget = req.query.budget !== undefined ? parseFloat(req.query.budget) : 10000;
    const result = await predictionService.getAutoPredictorRanking({
      riskMode,
      limit,
      horizon,
      targetReturn,
      maxRisk,
      region,
      sector,
      budget
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get individual asset Strategy Blueprint metrics (target price, stop loss floor, reward/risk ratio & history)
router.get('/profit-lock/:symbol', async (req, res) => {
  try {
    const symbol = req.params.symbol.toUpperCase().trim();
    const strategy = req.query.strategy || req.query.riskMode || 'balanced';
    const horizon = req.query.horizon || '30d';
    const targetReturn = req.query.targetReturn !== undefined ? parseFloat(req.query.targetReturn) : undefined;
    const maxRisk = req.query.maxRisk !== undefined ? parseFloat(req.query.maxRisk) : undefined;
    const budget = req.query.budget !== undefined ? parseFloat(req.query.budget) : 10000;
    const lockData = await predictionService.getAssetProfitLock(symbol, {
      riskMode: strategy,
      horizon,
      targetReturn,
      maxRisk,
      budget
    });
    res.json({ success: true, data: lockData });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get popular stock quotes
router.get('/popular', async (req, res) => {
  try {
    const quotes = await Promise.all(
      config.defaultSymbols.slice(0, 6).map(sym => marketDataService.getQuote(sym))
    );
    res.json({ success: true, data: quotes });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Batch live quote hydration for visible Screener / Watchlist pages (max 25 symbols per call)
router.post('/batch-quotes', async (req, res) => {
  try {
    const rawSymbols = Array.isArray(req.body?.symbols) ? req.body.symbols : [];
    if (rawSymbols.length === 0) {
      return res.json({ success: true, data: {}, quotes: {} });
    }
    const cleanSymbols = rawSymbols
      .map((s) => String(s || '').trim().toUpperCase())
      .filter((s) => s.length > 0 && s.length <= 20)
      .slice(0, 25);

    const data = await marketDataService.getBatchLiveQuotes(cleanSymbols);
    res.json({ success: true, data, quotes: data });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Get all market companies ranked from high to low with investment metrics
router.get('/all-markets', async (req, res) => {
  try {
    const { region, tier, sector, sortBy, order, search } = req.query;
    const cacheKey = `cache:all_markets:${region || 'all'}:${tier || 'all'}:${sector || 'all'}:${sortBy || 'marketCap'}:${order || 'desc'}:${search || ''}`;

    // Check hot-cache to handle high concurrent traffic
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return res.json({ success: true, data: JSON.parse(cached), cached: true });
    }

    const result = await marketDataService.getAllMarketCompanies({
      region,
      tier,
      sector,
      sortBy,
      order,
      search
    });

    // Cache result for 10 seconds (shields server under concurrent multi-user load)
    await cacheService.set(cacheKey, JSON.stringify(result), 'EX', 10);
    res.json({ success: true, data: result, cached: false });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Institutional Market Pulse Summary: live sector performance, sentiment breadth & top movers
router.get('/market-pulse-summary', async (req, res) => {
  try {
    const cacheKey = 'cache:market_pulse_summary:v1';
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return res.json({ success: true, data: JSON.parse(cached), cached: true });
    }

    const marketResult = await marketDataService.getAllMarketCompanies({
      region: 'all',
      tier: 'all',
      sector: 'all',
      sortBy: 'marketCap',
      order: 'desc',
      search: ''
    });

    const companies = Array.isArray(marketResult?.companies) ? marketResult.companies : [];
    const total = companies.length;
    let advancing = 0;
    let declining = 0;
    const sectorAgg = new Map();

    for (const c of companies) {
      const chg = Number(c?.changePercent ?? 0);
      if (chg >= 0) advancing++;
      else declining++;

      const sec = String(c?.sector || 'General').trim();
      if (!sectorAgg.has(sec)) {
        sectorAgg.set(sec, { sector: sec, sum: 0, count: 0, leader: c });
      }
      const bucket = sectorAgg.get(sec);
      bucket.sum += chg;
      bucket.count += 1;
      if (chg > Number(bucket.leader?.changePercent ?? -999)) {
        bucket.leader = c;
      }
    }

    const sectors = Array.from(sectorAgg.values())
      .filter((s) => s.count >= 2)
      .map((s) => ({
        sector: s.sector,
        avgChangePercent: Number((s.sum / s.count).toFixed(2)),
        count: s.count,
        leaderSymbol: s.leader?.symbol || ''
      }))
      .sort((a, b) => b.avgChangePercent - a.avgChangePercent)
      .slice(0, 6);

    const sortedByChange = [...companies].sort(
      (a, b) => Number(b?.changePercent ?? 0) - Number(a?.changePercent ?? 0)
    );
    const mapMover = (c) => ({
      symbol: c.symbol,
      name: c.name,
      price: Number(c.price || 0),
      changePercent: Number(c.changePercent || 0),
      currency: c.currency || 'USD',
      sector: c.sector || ''
    });

    const summary = {
      sentiment: {
        bullishPct: total > 0 ? Math.round((advancing / total) * 100) : 50,
        advancing,
        declining,
        total
      },
      sectors,
      topGainers: sortedByChange.slice(0, 5).map(mapMover),
      topLosers: sortedByChange.slice(-5).reverse().map(mapMover),
      updatedAt: new Date().toISOString()
    };

    await cacheService.set(cacheKey, JSON.stringify(summary), 'EX', 10);
    res.json({ success: true, data: summary, cached: false });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// Ingest any worldwide company on-demand from global exchanges via live Yahoo Finance feed
router.post('/fetch-global', async (req, res) => {
  try {
    const symbol = (req.body.symbol || req.query.symbol || '').toUpperCase().trim();
    if (!symbol) {
      return res.status(400).json({
        success: false,
        error: 'Ticker symbol is required (e.g. RACE, SPOT, ARM, SHEL.L, 7203.T)'
      });
    }

    const asset = await marketDataService.fetchGlobalTickerOnDemand(symbol);
    res.json({ success: true, data: asset });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
});

// Licensed Company News & Earnings Calendar (Finnhub when FINNHUB_API_KEY is configured; honest empty state otherwise)
router.get('/company-intel/:symbol', async (req, res) => {
  try {
    const symbol = String(req.params.symbol || 'AAPL').toUpperCase().trim();
    const marketFeedManager = require('../services/marketFeedManager');
    const fhKey = (marketFeedManager.configState?.finnhubApiKey || '').trim();
    if (!fhKey) {
      return res.json({
        success: true,
        symbol,
        configured: false,
        source: null,
        news: [],
        earnings: [],
        message: 'Configure FINNHUB_API_KEY to enable licensed company news and earnings calendar.'
      });
    }

    const cacheKey = `company-intel:${symbol}`;
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return res.json({ success: true, symbol, configured: true, cached: true, ...JSON.parse(cached) });
    }

    const axios = require('axios');
    const http = axios.create({ timeout: 4000 });
    const today = new Date().toISOString().slice(0, 10);
    const from30d = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
    const to90d = new Date(Date.now() + 90 * 86400000).toISOString().slice(0, 10);

    const [newsRes, earnRes] = await Promise.allSettled([
      http.get(`https://finnhub.io/api/v1/company-news?symbol=${encodeURIComponent(symbol)}&from=${from30d}&to=${today}&token=${encodeURIComponent(fhKey)}`),
      http.get(`https://finnhub.io/api/v1/calendar/earnings?symbol=${encodeURIComponent(symbol)}&from=${today}&to=${to90d}&token=${encodeURIComponent(fhKey)}`)
    ]);

    const news = newsRes.status === 'fulfilled' && Array.isArray(newsRes.value.data)
      ? newsRes.value.data.slice(0, 10).map((n) => ({
          headline: n.headline,
          source: n.source,
          url: n.url,
          publishedAt: n.datetime ? new Date(n.datetime * 1000).toISOString() : null,
          summary: n.summary || ''
        }))
      : [];

    const earnings = earnRes.status === 'fulfilled' && Array.isArray(earnRes.value.data?.earningsCalendar)
      ? earnRes.value.data.earningsCalendar.slice(0, 4).map((e) => ({
          date: e.date,
          quarter: e.quarter,
          year: e.year,
          epsEstimate: e.epsEstimate ?? null,
          revenueEstimate: e.revenueEstimate ?? null
        }))
      : [];

    const payload = { source: 'Finnhub', asOf: new Date().toISOString(), news, earnings };
    await cacheService.set(cacheKey, JSON.stringify(payload), 'EX', 1800);
    res.json({ success: true, symbol, configured: true, cached: false, ...payload });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;

