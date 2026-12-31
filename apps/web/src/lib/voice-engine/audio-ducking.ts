/** Safe reference-counted bridge for Android transient audio ducking. */

interface AudioFocusBridge {
  acquire?: () => Promise<void>;
  release?: () => Promise<void>;
}

interface WinCapacitor extends Window {
  Capacitor?: {
    Plugins?: {
      LaifosAudioFocus?: AudioFocusBridge;
    };
  };
}

let activeCount = 0;
let releaseTimer: ReturnType<typeof setTimeout> | null = null;
const DUCK_RELEASE_HOLD_MS = 520;

function getBridge(): AudioFocusBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as WinCapacitor).Capacitor?.Plugins?.LaifosAudioFocus;
  return bridge ?? null;
}

function releaseNativeNow(): void {
  if (releaseTimer !== null) {
    clearTimeout(releaseTimer);
    releaseTimer = null;
  }
  const bridge = getBridge();
  if (!bridge?.release) return;
  void bridge.release().catch(() => undefined);
}

export function acquireVoiceDucking(): void {
  activeCount += 1;
  if (releaseTimer !== null) {
    // Keep external music smoothly ducked across rapid countdown cues (3 -> 2 -> 1 -> Empieza).
    clearTimeout(releaseTimer);
    releaseTimer = null;
    return;
  }
  if (activeCount !== 1) return;
  const bridge = getBridge();
  if (!bridge?.acquire) return;
  void bridge.acquire().catch(() => undefined);
}

export function releaseVoiceDucking(): void {
  if (activeCount <= 0) return;
  activeCount -= 1;
  if (activeCount !== 0) return;
  if (releaseTimer !== null) clearTimeout(releaseTimer);
  releaseTimer = setTimeout(() => {
    releaseTimer = null;
    if (activeCount === 0) releaseNativeNow();
  }, DUCK_RELEASE_HOLD_MS);
}

/** Immediately releases Android audio focus (used on explicit stop, pause, or vault lock). */
export function flushVoiceDucking(): void {
  activeCount = 0;
  releaseNativeNow();
}
