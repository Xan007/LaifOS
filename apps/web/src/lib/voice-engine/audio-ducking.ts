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

function getBridge(): AudioFocusBridge | null {
  if (typeof window === 'undefined') return null;
  const bridge = (window as unknown as WinCapacitor).Capacitor?.Plugins?.LaifosAudioFocus;
  return bridge ?? null;
}

export function acquireVoiceDucking(): void {
  activeCount += 1;
  if (activeCount !== 1) return;
  const bridge = getBridge();
  if (!bridge?.acquire) return;
  void bridge.acquire().catch(() => undefined);
}

export function releaseVoiceDucking(): void {
  if (activeCount <= 0) return;
  activeCount -= 1;
  if (activeCount !== 0) return;
  const bridge = getBridge();
  if (!bridge?.release) return;
  void bridge.release().catch(() => undefined);
}
