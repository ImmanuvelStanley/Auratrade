import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { initMonitoring } from './utils/monitoring';

initMonitoring();

// Strip transient cache-bust param added by chunk recovery reload cleanly before React mounts
if (typeof window !== 'undefined') {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.has('_cb')) {
      url.searchParams.delete('_cb');
      const cleaned = `${url.pathname}${url.search}${url.hash}`;
      window.history.replaceState(window.history.state, '', cleaned || '/');
    }
  } catch {}

  // IMPORTANT: Do NOT call event.preventDefault() on vite:preloadError.
  // Preventing default makes Vite resolve __vitePreload() to `undefined`,
  // which turns into "Cannot read properties of undefined (reading 'Component')"
  // instead of rejecting cleanly into lazyWithRetry()'s retry + recovery flow.
  window.addEventListener('vite:preloadError', (event) => {
    console.warn('[Vite] Dynamic preload error caught cleanly:', event?.payload?.message || event?.payload);
  });
}

import { handleFallbackRequest } from './services/clientFallbackData';

// Bulletproof Fetch Interceptor: Handles production serverless endpoints and auto-fails-safe
// to rich institutional market data if deployed without an attached backend.
const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/$/, '');
const originalFetch = window.fetch;

window.fetch = async function (input, init) {
  const urlStr = typeof input === 'string' ? input : (input?.url || '');
  const isApi = urlStr.startsWith('/api') || (apiBase && urlStr.startsWith(`${apiBase}/api`));

  if (!isApi) {
    return originalFetch(input, init);
  }

  const targetUrl = apiBase && urlStr.startsWith('/api') ? `${apiBase}${urlStr}` : input;

  try {
    const res = await originalFetch(targetUrl, init);
    // If backend returns a successful API response or valid JSON error, use it
    const contentType = res.headers.get('content-type') || '';
    if (res.ok && contentType.includes('application/json')) {
      return res;
    }
    // Fall back only when static hosting returns non-JSON (e.g., HTML 404/fallback page)
    if (!contentType.includes('application/json')) {
      return handleFallbackRequest(urlStr, init);
    }
    return res;
  } catch (err) {
    // If network fails or host is unreachable, serve rich local live market data seamlessly
    return handleFallbackRequest(urlStr, init);
  }
};

if (typeof window !== 'undefined' && 'serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { updateViaCache: 'none' })
      .then((reg) => reg.update().catch(() => {}))
      .catch(() => {});
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <SocketProvider>
            <App />
          </SocketProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  </React.StrictMode>
);
