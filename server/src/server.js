require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const path = require('path');
const fs = require('fs');
const zlib = require('zlib');

const config = require('./config');
const { setupSocketManager } = require('./socket/socketManager');
const alertEngine = require('./services/alertEngine');
const ingestionWorker = require('./services/ingestionWorker');
const marketFeedManager = require('./services/marketFeedManager');
const securitySentinel = require('./services/securitySentinel');
const securityMiddleware = require('./middleware/securityMiddleware');
const store = require('./models/store');
const cacheService = require('./services/cacheService');
const logger = require('./utils/logger');

// Route Handlers
const authRoutes = require('./routes/authRoutes');
const stockRoutes = require('./routes/stockRoutes');
const watchlistRoutes = require('./routes/watchlistRoutes');
const alertRoutes = require('./routes/alertRoutes');
const portfolioRoutes = require('./routes/portfolioRoutes');
const aiRoutes = require('./routes/aiRoutes');
const securityRoutes = require('./routes/securityRoutes');
const marketFeedRoutes = require('./routes/marketFeedRoutes');

const app = express();
const server = http.createServer(app);

// Enable reverse proxy support (essential for Render, Heroku, Railway, Cloudflare, AWS ALB)
app.set('trust proxy', 1);

// 0. Structured Request ID & Latency Logger
app.use(logger.requestLogger);

// 1. Enterprise Security Headers (Anti-Clickjacking, Anti-Sniffing, XSS Filter)
app.use(securityMiddleware.hardenHeaders);

// 2. Real-Time IP Firewall (Immediately drops banned attacker IPs)
app.use(securityMiddleware.ipFirewall);

// Dynamic & Resilient CORS configuration
const rawClientUrl = process.env.CLIENT_URL || '';
const configuredOrigins = rawClientUrl
  .split(',')
  .map(u => u.trim().replace(/\/$/, ''))
  .filter(Boolean);

const defaultDevOrigins = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:3000',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:3000'
];

const isOriginAllowed = (origin) => {
  // Allow requests with no origin (e.g. mobile apps, curl, server-to-server)
  if (!origin) return true;
  // If in development, or if wildcard is explicitly enabled, or if CLIENT_URL is not set at all in production
  if (process.env.NODE_ENV !== 'production' || rawClientUrl === '*' || configuredOrigins.length === 0) {
    return true;
  }
  const cleanOrigin = origin.replace(/\/$/, '');
  if (defaultDevOrigins.includes(cleanOrigin) || configuredOrigins.includes(cleanOrigin)) {
    return true;
  }
  // Allow subdomains if configured with wildcard (e.g. *.vercel.app)
  const isWildcardMatch = configuredOrigins.some(allowed => {
    if (allowed.startsWith('*.')) {
      const suffix = allowed.slice(1);
      return cleanOrigin.endsWith(suffix);
    }
    return false;
  });
  if (isWildcardMatch) return true;

  return false;
};

app.use(cors({
  origin: (origin, callback) => {
    if (isOriginAllowed(origin)) {
      return callback(null, true);
    }
    console.warn(`[CORS] Rejected unpermitted origin: ${origin}`);
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Webhook-Secret', 'X-Webhook-Signature', 'X-Finnhub-Secret'],
  credentials: true
}));

// Limit incoming body size to prevent memory-exhaustion DoS attacks (preserve rawBody for webhook HMAC verification)
app.use(express.json({
  limit: '1mb',
  verify: (req, res, buf) => {
    req.rawBody = buf.toString('utf8');
  }
}));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));
app.use((req, _res, next) => {
  if (!req.body || typeof req.body !== 'object') {
    req.body = {};
  }
  next();
});

// 3. Deep Request & Payload Threat Scanner (SQLi, NoSQLi, XSS, Path Traversal, RCE)
app.use(securityMiddleware.threatDetector);

// 4. Adaptive Rate Limiter & Anti-Scraping Defense
app.use(securityMiddleware.adaptiveRateLimiter);

// 5. Lightweight Built-In Gzip Compression for JSON API payloads (> 2KB)
app.use('/api', (req, res, next) => {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!acceptEncoding.includes('gzip')) return next();
  const origJson = res.json.bind(res);
  res.json = (body) => {
    try {
      const payload = JSON.stringify(body);
      if (payload.length < 2048) {
        return origJson(body);
      }
      const compressed = zlib.gzipSync(Buffer.from(payload, 'utf8'));
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(compressed.length));
      return res.send(compressed);
    } catch {
      return origJson(body);
    }
  };
  next();
});

// Real-Time Socket.io Server Setup
const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ['GET', 'POST'],
    credentials: true
  },
  pingInterval: 25000,
  pingTimeout: 20000
});

// Attach io to engines
alertEngine.setSocketServer(io);
ingestionWorker.setSocketServer(io);
marketFeedManager.setSocketServer(io);
securitySentinel.setSocketServer(io);
setupSocketManager(io);

// Optional multi-instance fan-out: when REDIS_URL is set and @socket.io/redis-adapter is installed,
// broadcasts reach clients connected to any server instance (required to scale beyond one instance).
const attachRedisAdapter = () => {
  if (!config.redisUrl) return;
  try {
    const { createAdapter } = require('@socket.io/redis-adapter');
    const Redis = require('ioredis');
    const pubClient = new Redis(config.redisUrl, { maxRetriesPerRequest: 1, retryStrategy: (t) => Math.min(t * 500, 15000) });
    const subClient = pubClient.duplicate();
    pubClient.on('error', () => {});
    subClient.on('error', () => {});
    io.adapter(createAdapter(pubClient, subClient));
    console.log('[Socket.io] Redis adapter attached for multi-instance broadcasting.');
  } catch (err) {
    console.warn(`[Socket.io] Redis adapter unavailable (${err.message}). Running single-instance broadcasting.`);
  }
};

const isServerlessRuntime = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

// Clean response for /socket.io in serverless mode only (prevents index.html rewrite or JSON parse error).
// On an always-on server, Socket.io handles /socket.io itself before Express sees the request.
if (isServerlessRuntime) {
  app.all('/socket.io*', (req, res) => {
    res.status(200).json({
      status: 'serverless_stream_unavailable',
      message: 'WebSockets are not supported on serverless hosting. Clients fall back to REST polling.',
      upgrade: false
    });
  });
}

// Health Check (liveness): process is up
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    pollerActive: ingestionWorker.isRunning,
    runtime: isServerlessRuntime ? 'serverless' : 'server'
  });
});

// Readiness: dependencies + feed freshness. Returns 503 when the service should not receive public traffic.
app.get('/api/health/ready', async (req, res) => {
  await store.ensureMongoReady();
  const storeHealth = store.getHealth();
  const cacheHealth = cacheService.getHealth();
  const feed = ingestionWorker.getHealth();
  const staleAfter = config.feedStaleAfterSec;

  const checks = {
    store: { ok: !config.isProduction || storeHealth.durable || config.allowFileStore, ...storeHealth },
    cache: { ok: !cacheHealth.configured || cacheHealth.connected, ...cacheHealth },
    realtime: {
      ok: isServerlessRuntime || (feed.running && feed.secondsSinceLastTick !== null && feed.secondsSinceLastTick <= staleAfter),
      runtime: isServerlessRuntime ? 'serverless (no WebSockets, REST polling only)' : 'server',
      ...feed
    },
    marketData: {
      ok: true,
      preferredProvider: marketFeedManager.configState?.preferredProvider || 'auto',
      licensedProviderConfigured: Boolean(marketFeedManager.configState?.finnhubApiKey || marketFeedManager.configState?.alphaVantageKey),
      realFeedStale: feed.secondsSinceLastRealTick === null || feed.secondsSinceLastRealTick > staleAfter
    }
  };

  const ready = Object.values(checks).every((c) => c.ok);
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ready' : 'degraded',
    timestamp: new Date().toISOString(),
    checks
  });
});

// Public System Status & Live Global Exchange Market-Hours Endpoint (zero secrets exposed)
app.get('/api/health/status', async (req, res) => {
  try {
    const startedAt = Date.now();
    await store.ensureMongoReady();
    const { getExchangeSessions, getUpcomingHolidays } = require('./utils/marketHours');
    const storeHealth = store.getHealth();
    const cacheHealth = cacheService.getHealth();
    const feed = ingestionWorker.getHealth();
    const cfg = marketFeedManager.configState || {};
    const isRealKey = (val) => Boolean(val && !String(val).trim().toLowerCase().includes('your_'));
    const finnhubConfigured = isRealKey(process.env.FINNHUB_API_KEY) || isRealKey(cfg.finnhubApiKey);
    const twelveDataConfigured = isRealKey(process.env.TWELVEDATA_API_KEY) || isRealKey(cfg.twelveDataApiKey);
    const alphaVantageConfigured = isRealKey(process.env.ALPHA_VANTAGE_API_KEY) || isRealKey(cfg.alphaVantageKey);
    const geminiConfigured = isRealKey(process.env.GEMINI_API_KEY);
    const smtpConfigured = isRealKey(process.env.SMTP_USER) && isRealKey(process.env.SMTP_PASS);

    const exchanges = getExchangeSessions(new Date());
    const upcomingHolidays = getUpcomingHolidays(new Date(), 10);

    const services = [
      {
        id: 'api',
        name: 'API Gateway & Auth Engine',
        status: 'OPERATIONAL',
        detail: `${isServerlessRuntime ? 'Serverless Edge/Node' : 'Express + Socket.io'} · Uptime ${Math.floor(process.uptime())}s`
      },
      {
        id: 'database',
        name: 'Primary Data Store',
        status: storeHealth.durable ? 'OPERATIONAL' : (config.isProduction ? 'DEGRADED' : 'OPERATIONAL'),
        detail: storeHealth.durable ? 'MongoDB Atlas Connected' : 'Local Persistent Store (Dev)'
      },
      {
        id: 'cache',
        name: 'Quote & Intelligence Cache',
        status: (!cacheHealth.configured || cacheHealth.connected) ? 'OPERATIONAL' : 'DEGRADED',
        detail: cacheHealth.connected ? 'Redis Cluster Active' : 'High-Speed In-Memory Cache'
      },
      {
        id: 'quotes',
        name: 'Market Data Aggregation',
        status: 'OPERATIONAL',
        detail: [
          'Yahoo Finance',
          finnhubConfigured ? 'Finnhub' : null,
          twelveDataConfigured ? 'Twelve Data' : null,
          alphaVantageConfigured ? 'Alpha Vantage' : null
        ].filter(Boolean).join(' · ')
      },
      {
        id: 'ai',
        name: 'AI Copilot & Quant Engine',
        status: 'OPERATIONAL',
        detail: geminiConfigured ? 'Gemini Live Model + Portfolio Context' : 'Local Quantitative Engine Active'
      },
      {
        id: 'alerts',
        name: 'Alert & Order Cron Evaluator',
        status: 'OPERATIONAL',
        detail: `${smtpConfigured ? 'SMTP Email + ' : ''}In-App + Webhook Delivery · ${feed.running ? 'Poller Active' : 'Serverless On-Demand + Daily Cron'}`
      }
    ];

    const hasDegraded = services.some((s) => s.status !== 'OPERATIONAL');
    res.json({
      success: true,
      overallStatus: hasDegraded ? 'DEGRADED' : 'OPERATIONAL',
      timestamp: new Date().toISOString(),
      runtime: isServerlessRuntime ? 'serverless' : 'server',
      uptimeSeconds: Math.floor(process.uptime()),
      responseMs: Math.max(1, Date.now() - startedAt),
      exchanges,
      upcomingHolidays,
      services
    });
  } catch (err) {
    res.status(500).json({ success: false, overallStatus: 'DEGRADED', error: err.message });
  }
});

const ensureMongoForRequest = async (req, res, next) => {
  try {
    await store.ensureMongoReady();
    next();
  } catch (err) {
    next(err);
  }
};

// 24/7 Serverless Cron Endpoint: evaluates all active alerts & pending limit/SL/TP/trailing orders
const handleCronEvaluateMarkets = async (req, res) => {
  try {
    const crypto = require('crypto');
    const configuredSecret = String(process.env.CRON_SECRET || '').trim();
    const authHeader = String(req.headers.authorization || '').trim();
    const bearerSecret = authHeader.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : '';
    const headerSecret = String(req.headers['x-cron-secret'] || '').trim();
    const providedSecret = bearerSecret || headerSecret;

    if (configuredSecret) {
      const a = Buffer.from(providedSecret, 'utf8');
      const b = Buffer.from(configuredSecret, 'utf8');
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({ success: false, error: 'Unauthorized cron invocation.' });
      }
    } else if (config.isProduction) {
      return res.status(401).json({ success: false, error: 'CRON_SECRET is required in production.' });
    }

    const maxSymbols = Math.min(100, Math.max(1, parseInt(req.query.maxSymbols || req.body?.maxSymbols || '50', 10) || 50));
    const summary = await alertEngine.evaluateAllMarkets({ maxSymbols, refreshFromDb: true });
    res.json({ success: true, ...summary });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
};
app.get('/api/cron/evaluate-markets', ensureMongoForRequest, handleCronEvaluateMarkets);
app.post('/api/cron/evaluate-markets', ensureMongoForRequest, handleCronEvaluateMarkets);

// Mount API Routes
app.use('/api/auth', ensureMongoForRequest, authRoutes);
app.use('/api/stocks', stockRoutes);
app.use('/api/market', stockRoutes);
app.use('/api/watchlist', ensureMongoForRequest, watchlistRoutes);
app.use('/api/alerts', ensureMongoForRequest, alertRoutes);
app.use('/api/portfolio', ensureMongoForRequest, portfolioRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/security', ensureMongoForRequest, securityRoutes);
app.use('/api/market-feed', ensureMongoForRequest, marketFeedRoutes);

// Client Static Files & Single Page App (SPA) Handling
const candidatePaths = [
  path.join(__dirname, '../../dist'),
  path.join(__dirname, '../../client/dist')
];
const clientDistPath = candidatePaths.find(p => fs.existsSync(p)) || candidatePaths[0];
const hasClientDist = fs.existsSync(clientDistPath);

if (hasClientDist) {
  app.use(express.static(clientDistPath, {
    maxAge: '1d',
    setHeaders: (res, filePath) => {
      // Ensure index.html & sw.js are never cached so deployments update immediately
      if (filePath.endsWith('index.html') || filePath.endsWith('sw.js')) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    }
  }));
}

// Fallback Route for SPA and Root Path
app.get('*', (req, res) => {
  // Never serve index.html for missing hashed JS/CSS assets (prevents browser MIME errors & SW cache poisoning)
  if (req.path.startsWith('/assets/') || /\.(js|mjs|css|map|png|svg|ico|webp|woff2?)$/i.test(req.path)) {
    return res.status(404).type('text/plain').send('Asset not found');
  }

  // If API route was not found, return clean structured JSON 404
  if (req.path.startsWith('/api')) {
    return res.status(404).json({
      error: 'Endpoint not found',
      message: `The API route ${req.method} ${req.path} does not exist.`,
      availableRoutes: [
        '/api/health',
        '/api/stocks',
        '/api/watchlist',
        '/api/alerts',
        '/api/portfolio',
        '/api/ai/chat',
        '/api/security/status'
      ]
    });
  }

  // If production client build exists, serve the main single-page application
  const indexPath = path.join(clientDistPath, 'index.html');
  if (hasClientDist && fs.existsSync(indexPath)) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.sendFile(indexPath);
  }

  // If client dist has not been compiled yet, render an institutional Gateway & Status page
  res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>AuraTrade™ Institutional Workstation API Gateway</title>
  <style>
    body {
      background: #090d16;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
      padding: 1.5rem;
      box-sizing: border-box;
    }
    .card {
      background: rgba(15, 23, 42, 0.85);
      border: 1px solid rgba(6, 182, 212, 0.35);
      border-radius: 16px;
      padding: 2.5rem;
      max-width: 580px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.8), 0 0 35px rgba(6, 182, 212, 0.15);
      text-align: center;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      padding: 0.25rem 0.75rem;
      background: rgba(16, 185, 129, 0.15);
      border: 1px solid rgba(16, 185, 129, 0.35);
      border-radius: 9999px;
      color: #34d399;
      font-size: 0.78rem;
      font-weight: 700;
      margin-bottom: 1.25rem;
    }
    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #10b981;
      box-shadow: 0 0 8px #10b981;
    }
    h1 {
      margin: 0 0 0.5rem;
      font-size: 1.6rem;
      color: #ffffff;
    }
    p {
      color: #94a3b8;
      font-size: 0.92rem;
      line-height: 1.6;
      margin: 0 0 1.5rem;
    }
    .btn {
      display: inline-block;
      background: linear-gradient(135deg, #06b6d4, #6366f1);
      color: #ffffff;
      padding: 0.75rem 1.6rem;
      border-radius: 8px;
      font-weight: 700;
      text-decoration: none;
      box-shadow: 0 4px 18px rgba(6, 182, 212, 0.35);
      transition: transform 0.2s ease;
    }
    .btn:hover {
      transform: translateY(-2px);
    }
    .meta-box {
      margin-top: 1.75rem;
      padding: 1rem;
      border-radius: 8px;
      background: rgba(255, 255, 255, 0.03);
      border: 1px solid rgba(255, 255, 255, 0.08);
      display: flex;
      justify-content: space-around;
      font-size: 0.8rem;
      color: #94a3b8;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge"><span class="dot"></span>CORE API & WEBSOCKET ENGINE ONLINE</div>
    <h1>AuraTrade™ Backend Gateway</h1>
    <p>The institutional real-time market server, WebSocket streaming engine, and AI advisor services are running healthy on port 5000.</p>
    <a href="http://localhost:5173" class="btn">Launch Web Workstation (Port 5173)</a>
    <div class="meta-box">
      <div><strong>Health:</strong> <a href="/api/health" style="color: #38bdf8;">/api/health</a></div>
      <div><strong>WebSocket:</strong> ws://localhost:5000</div>
      <div><strong>Quotes:</strong> <a href="/api/stocks" style="color: #38bdf8;">/api/stocks</a></div>
    </div>
  </div>
</body>
</html>`);
});

// 5. Data Leakage & Information Disclosure Prevention Error Boundary
app.use(securityMiddleware.dataLeakagePreventer);

// Start Server if run directly from CLI (e.g. node server/src/server.js)
if (require.main === module) {
  // Fail fast on unsafe production configuration instead of silently running insecure / non-durable
  if (config.isProduction) {
    const { errors, warnings } = config.validateProductionConfig();
    warnings.forEach((w) => console.warn(`[Config] WARNING: ${w}`));
    if (errors.length > 0) {
      errors.forEach((e) => console.error(`[Config] FATAL: ${e}`));
      console.error('[Config] Refusing to start in production with unsafe configuration. See server/.env.example.');
      process.exit(1);
    }
  }

  attachRedisAdapter();

  server.listen(config.port, () => {
    console.log(`====================================================`);
    console.log(`🚀 Real-Time Stock Market Server running on port ${config.port}`);
    console.log(`📡 WebSocket Gateway ready at ws://localhost:${config.port}`);
    console.log(`📊 Health check: http://localhost:${config.port}/api/health`);
    console.log(`====================================================`);

    // Start background shared poller & ingestion worker
    ingestionWorker.start();

    // Start licensed Finnhub WebSocket trade stream when FINNHUB_API_KEY is configured
    const marketDataService = require('./services/marketDataService');
    marketFeedManager.startLiveStreams((rawTick) => marketDataService.ingestExternalTick(rawTick));

    // Start autonomous backend intrusion defense daemon
    securitySentinel.start();
  });
}

// Export Express app for Vercel Serverless Functions
module.exports = app;

// Graceful shutdown (SIGINT for local dev, SIGTERM for cloud platforms)
const gracefulShutdown = async (signal) => {
  console.log(`\n[Server] ${signal} received. Gracefully shutting down...`);
  ingestionWorker.stop();
  marketFeedManager.stopLiveStreams();
  securitySentinel.stop();
  try {
    await store.close();
  } catch (err) {
    console.error('[Server] Store shutdown error:', err.message);
  }
  server.close(() => {
    console.log('[Server] Closed all connections.');
    process.exit(0);
  });
  // Force exit if server doesn't close within 10 seconds
  setTimeout(() => {
    console.error('[Server] Forced shutdown after timeout.');
    process.exit(1);
  }, 10000);
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

// Prevent server crash on unhandled errors in production
process.on('unhandledRejection', (reason) => {
  logger.captureException(reason instanceof Error ? reason : new Error(String(reason)), { source: 'unhandledRejection' });
});

process.on('uncaughtException', (err) => {
  logger.captureException(err, { source: 'uncaughtException' });
  // Give time to flush logs before exit
  setTimeout(() => process.exit(1), 1000);
});
