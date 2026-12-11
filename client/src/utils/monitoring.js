/**
 * Lightweight browser error monitoring helper.
 * Active only when VITE_SENTRY_DSN is configured; otherwise logs cleanly in dev.
 */
let initialized = false;
let sentryDsn = '';

export function initMonitoring() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;
  sentryDsn = String(import.meta.env?.VITE_SENTRY_DSN || '').trim();

  window.addEventListener('error', (event) => {
    if (event?.error) {
      captureException(event.error, { source: 'window.onerror' });
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    if (event?.reason) {
      captureException(event.reason, { source: 'unhandledrejection' });
    }
  });
}

export function captureException(error, context = {}) {
  const message = error?.message || String(error);
  if (!sentryDsn) {
    if (import.meta.env?.DEV) {
      console.warn('[Monitoring]', message, context);
    }
    return;
  }

  try {
    // Lightweight beacon to Sentry DSN envelope endpoint if configured
    const url = new URL(sentryDsn);
    const projectId = url.pathname.replace(/^\//, '');
    const publicKey = url.username;
    if (!projectId || !publicKey) return;
    const envelopeUrl = `${url.protocol}//${url.host}/api/${projectId}/envelope/?sentry_key=${encodeURIComponent(publicKey)}&sentry_version=7`;
    const header = JSON.stringify({ sent_at: new Date().toISOString() });
    const itemHeader = JSON.stringify({ type: 'event' });
    const eventPayload = JSON.stringify({
      level: 'error',
      platform: 'javascript',
      message,
      extra: context,
      environment: import.meta.env?.MODE || 'production'
    });
    const body = `${header}\n${itemHeader}\n${eventPayload}`;
    if (navigator.sendBeacon) {
      navigator.sendBeacon(envelopeUrl, body);
    }
  } catch {}
}
