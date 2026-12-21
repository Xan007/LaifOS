import { useEffect } from 'react';

export const NEVER_AUTO_LOCK_MINUTES = 1440;

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'scroll', 'touchstart'] as const;

export function useAutoLock({
  enabled,
  minutes,
  onLock,
}: {
  enabled: boolean;
  minutes: number;
  onLock: () => void;
}) {
  // Manual shortcut: Ctrl/Cmd + Shift + L
  useEffect(() => {
    if (!enabled) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 'l') {
        event.preventDefault();
        onLock();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled, onLock]);

  // Inactivity timer
  useEffect(() => {
    if (!enabled || minutes >= NEVER_AUTO_LOCK_MINUTES || minutes <= 0) return;

    const timeoutMs = minutes * 60 * 1000;
    let timerId = window.setTimeout(onLock, timeoutMs);

    const resetTimer = () => {
      window.clearTimeout(timerId);
      timerId = window.setTimeout(onLock, timeoutMs);
    };

    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, resetTimer, { passive: true });
    }

    return () => {
      window.clearTimeout(timerId);
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, resetTimer);
      }
    };
  }, [enabled, minutes, onLock]);
}
