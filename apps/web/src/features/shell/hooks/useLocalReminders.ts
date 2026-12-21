import { useEffect } from 'react';
import { usePlatform } from '@laifos/platform';
import { DEFAULT_REMINDER_MESSAGE, loadReminderConfig } from '../../reminders/pushClient';

export function useLocalReminders() {
  const platform = usePlatform();
  useEffect(() => {
    if (!platform.capabilities.localNotifications) return;
    const config = loadReminderConfig();
    if (
      !config.enabled ||
      (platform.runtime === 'android' && config.mode !== 'inactivity' && config.mode !== 'both')
    )
      return;
    void platform.notifications
      .scheduleLocalReminder(
        {
          enabled: true,
          mode: config.mode,
          preferredHour: config.preferredHour,
          inactivityDays: config.inactivityDays,
          customMessage: config.customMessage.trim() || DEFAULT_REMINDER_MESSAGE,
        },
        false,
      )
      .catch(() => undefined);
  }, [platform.capabilities.localNotifications, platform.notifications, platform.runtime]);
}
