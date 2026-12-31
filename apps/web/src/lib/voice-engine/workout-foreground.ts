/** Safe bridge for the Android mediaPlayback foreground service during active workouts. */

interface WorkoutForegroundBridge {
  start?: (opts: { title?: string; phase?: string }) => Promise<void>;
  update?: (opts: { title?: string; phase?: string }) => Promise<void>;
  stop?: () => Promise<void>;
}

interface WinCapacitor extends Window {
  Capacitor?: {
    Plugins?: {
      LaifosWorkoutForeground?: WorkoutForegroundBridge;
    };
  };
}

let running = false;

function getBridge(): WorkoutForegroundBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as WinCapacitor).Capacitor?.Plugins?.LaifosWorkoutForeground ?? null;
}

export function syncWorkoutForeground(active: boolean, title?: string, phase?: string): void {
  const bridge = getBridge();
  if (!bridge) {
    running = active;
    return;
  }
  if (!active) {
    if (!running) return;
    running = false;
    void bridge.stop?.().catch(() => undefined);
    return;
  }
  if (!running) {
    running = true;
    void bridge.start?.({ title, phase }).catch(() => undefined);
    return;
  }
  void bridge.update?.({ title, phase }).catch(() => undefined);
}

export function stopWorkoutForeground(): void {
  if (!running) return;
  running = false;
  const bridge = getBridge();
  void bridge?.stop?.().catch(() => undefined);
}
