import type { PlatformScreenWakeService } from './types.ts';

interface WakeLockSentinelLike {
  released?: boolean;
  release(): Promise<void>;
}
interface NavigatorWithWakeLock {
  wakeLock?: {
    request(type: 'screen'): Promise<WakeLockSentinelLike>;
  };
}

export function createWebScreenWake(): PlatformScreenWakeService {
  let desired = false;
  let sentinel: WakeLockSentinelLike | null = null;
  let listenerBound = false;

  const acquire = async () => {
    if (!desired || typeof navigator === 'undefined') return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const wl = (navigator as unknown as NavigatorWithWakeLock).wakeLock;
    if (!wl) return;
    try {
      sentinel = await wl.request('screen');
    } catch {
      sentinel = null;
    }
  };

  const onVisibility = () => {
    if (desired && document.visibilityState === 'visible' && (!sentinel || sentinel.released)) {
      void acquire();
    }
  };

  return {
    async keepAwake() {
      desired = true;
      if (!listenerBound && typeof document !== 'undefined') {
        document.addEventListener('visibilitychange', onVisibility);
        listenerBound = true;
      }
      if (!sentinel || sentinel.released) await acquire();
    },
    async allowSleep() {
      desired = false;
      if (listenerBound && typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility);
        listenerBound = false;
      }
      const current = sentinel;
      sentinel = null;
      await current?.release().catch(() => undefined);
    },
  };
}
