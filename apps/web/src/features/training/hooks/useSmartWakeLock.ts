import { useEffect, useRef } from 'react';
import { preferences } from '../../settings/rhythm';
import { restAlert } from '@laifos/core';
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
      const fire = platform.runtime === 'android'
        ? restAlert(backgroundAlertAtMs,Date.now(),document.hidden,preferences())
        : document.hidden && backgroundAlertAtMs;
      if (fire) {
        void notif.scheduleTimerAlert?.(fire, alertTitle, alertBody).catch(() => undefined);
      } else {
        void notif.cancelTimerAlert?.().catch(() => undefined);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    handleVisibility();
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      if (!document.hidden) void notif.cancelTimerAlert?.().catch(() => undefined);
    };
  }, [backgroundAlertAtMs, alertTitle, alertBody, platform.notifications]);
}
