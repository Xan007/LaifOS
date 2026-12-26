import { useEffect, useRef } from 'react';
import { usePlatform } from '@laifos/platform';

export function useSmartWakeLock({
  autoWake,
  manualLock,
  backgroundAlertAtMs,
  alertTitle = 'Entreno',
  alertBody = 'Terminó el descanso.',
}: {
  autoWake: boolean;
  manualLock: boolean;
  backgroundAlertAtMs: number | null;
  alertTitle?: string;
  alertBody?: string;
}) {
  const platform = usePlatform();
  const wakeActiveRef = useRef(false);
  const shouldWake = autoWake || manualLock;

  useEffect(() => {
    const service = platform.screenWake;
    if (!service) return;
    if (shouldWake && !wakeActiveRef.current) {
      wakeActiveRef.current = true;
      void service.keepAwake().catch(() => undefined);
    } else if (!shouldWake && wakeActiveRef.current) {
      wakeActiveRef.current = false;
      void service.allowSleep().catch(() => undefined);
    }
  }, [shouldWake, platform.screenWake]);

  useEffect(() => {
    return () => {
      if (wakeActiveRef.current) {
        wakeActiveRef.current = false;
        void platform.screenWake?.allowSleep().catch(() => undefined);
      }
    };
  }, [platform.screenWake]);

  useEffect(() => {
    const notif = platform.notifications;
    if (!notif.scheduleTimerAlert || !notif.cancelTimerAlert) return;

    const handleVisibility = () => {
      if (document.visibilityState === 'hidden' && backgroundAlertAtMs) {
        void notif.scheduleTimerAlert?.(backgroundAlertAtMs, alertTitle, alertBody).catch(() => undefined);
      } else {
        void notif.cancelTimerAlert?.().catch(() => undefined);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    if (document.hidden) handleVisibility();
    else if (!backgroundAlertAtMs) {
      void notif.cancelTimerAlert().catch(() => undefined);
    }
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      void notif.cancelTimerAlert?.().catch(() => undefined);
    };
  }, [backgroundAlertAtMs, alertTitle, alertBody, platform.notifications]);
}
