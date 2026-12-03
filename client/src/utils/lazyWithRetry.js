import { lazy } from 'react';

const RELOAD_GUARD_KEY = 'auratrade_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 15000;

export function isChunkLoadError(err) {
  const msg = String(err?.message || err || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Loading chunk') ||
    msg.includes('ChunkLoadError') ||
    msg.includes('error loading dynamically imported module')
  );
}

/**
 * Clears stale Service Worker caches and reloads the page at most once per 15s
 * so users seamlessly recover when a new deployment rotates Vite chunk hashes.
 */
export async function recoverFromChunkError() {
  if (typeof window === 'undefined') return false;
  try {
    const lastReload = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || 0);
    if (Date.now() - lastReload < RELOAD_COOLDOWN_MS) {
      return false;
    }
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
  } catch {}

  try {
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
  } catch {}

  window.location.reload();
  return true;
}

/**
 * Resilient React.lazy wrapper: retries once on transient network hiccups,
 * then auto-recovers via cache-busted reload if a deployment rotated chunk hashes.
 */
export function lazyWithRetry(importer, exportName) {
  return lazy(async () => {
    try {
      const mod = await importer();
      return exportName ? { default: mod[exportName] } : mod;
    } catch (firstErr) {
      // Short retry for transient network blip
      await new Promise((r) => setTimeout(r, 450));
      try {
        const mod = await importer();
        return exportName ? { default: mod[exportName] } : mod;
      } catch (secondErr) {
        if (isChunkLoadError(secondErr)) {
          const reloaded = await recoverFromChunkError();
          if (reloaded) {
            return new Promise(() => {}); // Wait cleanly while browser reloads
          }
        }
        throw secondErr;
      }
    }
  });
}
