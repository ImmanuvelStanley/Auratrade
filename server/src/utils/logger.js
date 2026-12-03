const crypto = require('crypto');

const isProd = process.env.NODE_ENV === 'production';
let sentryClient = null;

function initSentryIfConfigured() {
  const dsn = (process.env.SENTRY_DSN || '').trim();
  if (!dsn || sentryClient) return;
  try {
    const Sentry = require('@sentry/node');
    Sentry.init({
      dsn,
      environment: process.env.NODE_ENV || 'development',
      tracesSampleRate: 0.1
    });
    sentryClient = Sentry;
  } catch {
    // @sentry/node not installed; structured logs still capture all errors cleanly
  }
}

initSentryIfConfigured();

function emit(level, message, meta = {}) {
  const entry = {
    ts: new Date().toISOString(),
    level,
    msg: message,
    ...meta
  };
  const line = isProd ? JSON.stringify(entry) : `[${entry.ts}] ${level.toUpperCase()} ${message}${Object.keys(meta).length ? ' ' + JSON.stringify(meta) : ''}`;
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

function captureException(err, context = {}) {
  emit('error', err?.message || String(err), {
    stack: isProd ? undefined : err?.stack,
    ...context
  });
  if (sentryClient) {
    try {
      sentryClient.captureException(err, { extra: context });
    } catch {}
  }
}

function requestLogger(req, res, next) {
  const reqId = req.headers['x-request-id'] || crypto.randomUUID();
  req.requestId = reqId;
  res.setHeader('X-Request-Id', reqId);

  const startedAt = Date.now();
  res.on('finish', () => {
    if (req.path === '/api/health' || req.path.startsWith('/assets/')) return;
    const durationMs = Date.now() - startedAt;
    if (res.statusCode >= 500 || durationMs > 2000) {
      emit(res.statusCode >= 500 ? 'error' : 'warn', 'http_request', {
        reqId,
        method: req.method,
        path: req.path,
        status: res.statusCode,
        durationMs
      });
    }
  });
  next();
}

module.exports = {
  info: (msg, meta) => emit('info', msg, meta),
  warn: (msg, meta) => emit('warn', msg, meta),
  error: (msg, meta) => emit('error', msg, meta),
  captureException,
  requestLogger
};
