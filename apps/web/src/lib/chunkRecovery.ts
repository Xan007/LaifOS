declare global {
  interface Window {
    __LAIFOS_BOOTED__?: boolean;
  }
}

export const CHUNK_RECOVERY_KEY = 'laifos:chunk-recovery-at';
export const RECOVERY_COOLDOWN_MS = 30_000;

interface VitePreloadErrorEvent extends Event {
  payload?: unknown;
}

const CHUNK_ERROR_PATTERNS = [
  'chunkloaderror',
  'failed to fetch dynamically imported module',
  'importing a module script failed',
  'error loading dynamically imported module',
  'unable to preload css',
  'loading chunk',
  'failed to load module script',
  'mime type of "text/html"',
  "mime type of 'text/html'",
  'expected a javascript-or-wasm module script',
];

function extractErrorText(error: unknown): string {
  if (typeof error === 'string') return error;
  if (error instanceof Error) {
    return `${error.name} ${error.message}`;
  }
  if (error && typeof error === 'object') {
    const record = error as { name?: unknown; message?: unknown };
    const name = typeof record.name === 'string' ? record.name : '';
    const message = typeof record.message === 'string' ? record.message : '';
    return `${name} ${message}`;
  }
  return '';
}

export function isChunkLoadError(error: unknown): boolean {
  const text = extractErrorText(error).toLowerCase();
  if (!text) return false;
  return CHUNK_ERROR_PATTERNS.some((pattern) => text.includes(pattern));
}

export async function clearAppCachesAndReload(reload?: () => void): Promise<void> {
  if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
    try {
      const registrations = await navigator.serviceWorker.getRegistrations();
      await Promise.all(registrations.map((registration) => registration.unregister()));
    } catch {
      // Proceed even if service worker unregister fails.
    }
  }

  if (typeof window !== 'undefined' && 'caches' in window && window.caches) {
    try {
      const keys = await window.caches.keys();
      await Promise.all(keys.map((key) => window.caches.delete(key)));
    } catch {
      // Proceed even if cache deletion fails.
    }
  }

  const doReload = reload ?? (() => window.location.reload());
  doReload();
}

export function tryAutoRecoverChunkError(
  error: unknown,
  opts?: { now?: number; storage?: Storage; onRecover?: () => void },
): boolean {
  if (!isChunkLoadError(error)) return false;

  const now = opts?.now ?? Date.now();
  const storage =
    opts?.storage ?? (typeof window !== 'undefined' ? window.sessionStorage : undefined);

  if (storage) {
    try {
      const raw = storage.getItem(CHUNK_RECOVERY_KEY);
      const lastAttempt = raw ? Number(raw) : 0;
      if (Number.isFinite(lastAttempt) && lastAttempt > 0 && now - lastAttempt < RECOVERY_COOLDOWN_MS) {
        return false;
      }
      storage.setItem(CHUNK_RECOVERY_KEY, String(now));
    } catch {
      // If sessionStorage is unavailable, avoid risking an infinite reload loop.
      return false;
    }
  }

  if (opts?.onRecover) {
    opts.onRecover();
  } else {
    void clearAppCachesAndReload();
  }
  return true;
}

export function installChunkRecoveryListeners(): () => void {
  if (typeof window === 'undefined') return () => undefined;

  const handlePreloadError = (event: Event) => {
    const preloadEvent = event as VitePreloadErrorEvent;
    const recovered = tryAutoRecoverChunkError(preloadEvent.payload ?? preloadEvent);
    if (recovered) {
      event.preventDefault();
    }
  };

  window.addEventListener('vite:preloadError', handlePreloadError);
  return () => {
    window.removeEventListener('vite:preloadError', handlePreloadError);
  };
}
