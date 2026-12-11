require('dotenv').config();

const isProduction = process.env.NODE_ENV === 'production';
const DEV_JWT_FALLBACK = 'dev_only_insecure_jwt_secret_change_me';
const PLACEHOLDER_SECRETS = new Set([
  '',
  'REPLACE_WITH_64_CHAR_RANDOM_HEX',
  'super_secret_stock_jwt_token_key_2026',
  DEV_JWT_FALLBACK
]);

const parseBool = (val, fallback = false) => {
  if (val === undefined || val === null || val === '') return fallback;
  return ['1', 'true', 'yes', 'on'].includes(String(val).trim().toLowerCase());
};

const config = {
  isProduction,
  port: process.env.PORT || 5000,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  jwtSecret: process.env.JWT_SECRET || DEV_JWT_FALLBACK,
  redisUrl: process.env.REDIS_URL || null,
  mongoUri: process.env.MONGODB_URI || null,
  pollIntervalMs: parseInt(process.env.POLL_INTERVAL_MS, 10) || 3000,
  cacheTtlSec: parseInt(process.env.CACHE_TTL_SEC, 10) || 4,
  feedStaleAfterSec: parseInt(process.env.FEED_STALE_AFTER_SEC, 10) || 60,
  finnhubApiKey: process.env.FINNHUB_API_KEY || '',
  twelveDataApiKey: process.env.TWELVEDATA_API_KEY || '',
  alphaVantageKey: process.env.ALPHA_VANTAGE_KEY || '',
  feedRoutes: {
    US: (process.env.FEED_ROUTE_US || 'auto').trim().toLowerCase(),
    NSE: (process.env.FEED_ROUTE_NSE || 'auto').trim().toLowerCase(),
    MCX: (process.env.FEED_ROUTE_MCX || 'auto').trim().toLowerCase()
  },
  googleClientId: (process.env.GOOGLE_CLIENT_ID || '').trim(),
  googleClientSecret: (process.env.GOOGLE_CLIENT_SECRET || '').trim(),
  appleClientId: (process.env.APPLE_CLIENT_ID || '').trim(),
  adminEmails: (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  // Escape hatches (explicit opt-in only). Never enable these for a real public deployment.
  allowFileStore: parseBool(process.env.ALLOW_FILE_STORE, !isProduction),
  allowSimulator: parseBool(process.env.ALLOW_SIMULATOR, !isProduction),
  allowUnverifiedOAuth: parseBool(process.env.ALLOW_UNVERIFIED_OAUTH, !isProduction),
  defaultSymbols: ['AAPL', 'MSFT', 'GOOGL', 'AMZN', 'NVDA', 'TSLA', 'META', 'SPY', 'QQQ', 'GOLD', 'SILVER', 'GOLD.MCX', 'SILVER.MCX']
};

/**
 * Validates configuration required for a safe public production deployment.
 * Returns { errors, warnings }. Errors must block server start-up in production.
 */
config.validateProductionConfig = () => {
  const errors = [];
  const warnings = [];

  const secret = process.env.JWT_SECRET || '';
  if (PLACEHOLDER_SECRETS.has(secret.trim())) {
    errors.push('JWT_SECRET is missing or still a placeholder. Generate one with: node -e "console.log(require(\'crypto\').randomBytes(64).toString(\'hex\'))"');
  } else if (secret.length < 32) {
    errors.push('JWT_SECRET must be at least 32 characters long.');
  }

  if (!config.mongoUri && !config.allowFileStore) {
    errors.push('MONGODB_URI is required in production (the file store is wiped on restarts). Set ALLOW_FILE_STORE=true only for private demos.');
  }

  if (!process.env.CLIENT_URL || process.env.CLIENT_URL.trim() === '*') {
    warnings.push('CLIENT_URL is not restricted. Set it to your public domain(s) to lock down CORS.');
  }
  if (!config.redisUrl) {
    warnings.push('REDIS_URL not set: running single-instance with in-memory cache (fine for one server, required to scale out).');
  }
  if (!config.finnhubApiKey && !config.alphaVantageKey) {
    warnings.push('No licensed market data key (FINNHUB_API_KEY / ALPHA_VANTAGE_KEY). Quotes will be delayed/unofficial and labelled as such.');
  }

  return { errors, warnings };
};

module.exports = config;
