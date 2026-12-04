import { lazy } from 'react';

const RELOAD_GUARD_KEY = 'auratrade_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 12000;

export function isChunkLoadError(err) {
  const msg = String(err?.message || err || '');
  return (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('Loading chunk') ||
    msg.includes('ChunkLoadError') ||
    msg.includes('error loading dynamically imported module') ||
    msg.includes('Unable to preload CSS') ||
    msg.includes('is not a valid JavaScript MIME type') ||
    msg.includes('Cannot read properties of undefined') ||
    msg.includes('Loaded module') ||
    msg.includes('Missing export')
  );
}

/**
 * Clears stale Service Worker & CacheStorage entries and navigates with a
 * cache-busting query token so browsers fetch the fresh HTML & chunk manifest
 * rather than re-serving a stale index.html from disk/CDN cache.
 */
export async function recoverFromChunkError({ force = false } = {}) {
  if (typeof window === 'undefined') return false;
  try {
    const lastReload = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || 0);
    if (!force && Date.now() - lastReload < RELOAD_COOLDOWN_MS) {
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

  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.update().catch(() => {})));
    }
  } catch {}

  try {
    const url = new URL(window.location.href);
    url.searchParams.set('_cb', String(Date.now()));
    window.location.replace(url.toString());
  } catch {
    window.location.reload();
  }
  return true;
}

function resolveLoadedModule(mod, exportName) {
  if (!mod || (typeof mod !== 'object' && typeof mod !== 'function')) {
    throw new Error(`ChunkLoadError: Loaded module for "${exportName || 'default'}" was empty or undefined`);
  }
  if (exportName) {
    const exported = mod[exportName];
    if (!exported) {
      throw new Error(`ChunkLoadError: Missing export "${exportName}" in loaded module`);
    }
    return { default: exported };
  }
  const fallbackExport = mod.default || mod;
  if (!fallbackExport) {
    throw new Error('ChunkLoadError: Loaded module had no default export');
  }
  return mod.default ? mod : { default: fallbackExport };
}

/**
 * Resilient React.lazy wrapper: retries once on transient network hiccups,
 * validates the resolved module namespace before handing it to React,
 * and auto-recovers via cache-busted reload if a deployment rotated chunk hashes.
 */
export function lazyWithRetry(importer, exportName) {
  return lazy(async () => {
    try {
      const mod = await importer();
      return resolveLoadedModule(mod, exportName);
    } catch (firstErr) {
      // Short retry for transient network blip
      await new Promise((r) => setTimeout(r, 400));
      try {
        const mod = await importer();
        return resolveLoadedModule(mod, exportName);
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
