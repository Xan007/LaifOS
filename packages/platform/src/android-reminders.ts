import type {
  AndroidBridgeDeps,
  AndroidLocalNotificationsBridge,
  AndroidNotificationItem,
} from './android-adapter.ts';
import type { LocalReminderSchedule, PlatformNotificationsService } from './types.ts';
const REMINDER_CHANNEL_ID = 'laifos-gentle-reminders';
const TIMER_CHANNEL_ID = 'laifos-training-timer';
const DAILY_NOTIFICATION_ID = 4101;
const INACTIVITY_NOTIFICATION_ID = 4102;
const TEST_NOTIFICATION_ID = 4103;
const TIMER_NOTIFICATION_ID = 4104;
export function computeInactivityTriggerDate(now: Date, inactivityDays: number, preferredHour: number): Date {
  const safeDays = Math.max(1, Math.min(30, Math.floor(inactivityDays)));
  const safeHour = Math.max(0, Math.min(23, Math.floor(preferredHour)));
  const trigger = new Date(now.getTime());
  trigger.setDate(trigger.getDate() + safeDays);
  trigger.setHours(safeHour, 0, 0, 0);
  return trigger;
}

async function ensureNotificationReady(
  notifications: AndroidLocalNotificationsBridge,
  prompt = true,
): Promise<boolean> {
  const status = await notifications.checkPermissions();
  if (status.display !== 'granted') {
    if (!prompt) return false;
    const requested = await notifications.requestPermissions();
    if (requested.display !== 'granted') {
      throw new Error('Activa los avisos de LaifOS en los ajustes de Android.');
    }
  }
  await notifications.createChannel({
    id: REMINDER_CHANNEL_ID,
    name: 'Recordatorios discretos',
    description: 'Avisos suaves y locales de LaifOS sin contenido privado.',
    importance: 3,
  });
  return true;
}

export function androidReminders(deps: AndroidBridgeDeps): PlatformNotificationsService {
  const service: PlatformNotificationsService = {
    async scheduleLocalReminder(schedule: LocalReminderSchedule, prompt = true) {
      const notifications = await deps.loadNotifications();
      if (!schedule.enabled) {
        await notifications.cancel({
          notifications: [{ id: DAILY_NOTIFICATION_ID }, { id: INACTIVITY_NOTIFICATION_ID }],
        });
        return;
      }
      if (!(await ensureNotificationReady(notifications, prompt))) return;
      await notifications.cancel({
        notifications: [{ id: DAILY_NOTIFICATION_ID }, { id: INACTIVITY_NOTIFICATION_ID }],
      });
      const body = schedule.customMessage.trim().slice(0, 120) || 'Toca para abrir LaifOS.';
      const items: AndroidNotificationItem[] = [];
      if (schedule.mode === 'daily' || schedule.mode === 'both') {
        items.push({
          id: DAILY_NOTIFICATION_ID,
          title: 'LaifOS',
          body,
          channelId: REMINDER_CHANNEL_ID,
          extra: { action: 'gentle-return' },
          schedule: {
            on: { hour: Math.max(0, Math.min(23, Math.floor(schedule.preferredHour))), minute: 0 },
            repeats: true,
            allowWhileIdle: true,
          },
        });
      }
      if (schedule.mode === 'inactivity' || schedule.mode === 'both') {
        items.push({
          id: INACTIVITY_NOTIFICATION_ID,
          title: 'LaifOS',
          body,
          channelId: REMINDER_CHANNEL_ID,
          extra: { action: 'gentle-return' },
          schedule: {
            at: computeInactivityTriggerDate(deps.now(), schedule.inactivityDays, schedule.preferredHour),
            allowWhileIdle: true,
          },
        });
      }
      if (items.length > 0) await notifications.schedule({ notifications: items });
    },
    async cancelLocalReminder() {
      const notifications = await deps.loadNotifications();
      await notifications.cancel({
        notifications: [{ id: DAILY_NOTIFICATION_ID }, { id: INACTIVITY_NOTIFICATION_ID }],
      });
    },
    async sendLocalTest(message: string) {
      const notifications = await deps.loadNotifications();
      await ensureNotificationReady(notifications);
      await notifications.schedule({
        notifications: [
          {
            id: TEST_NOTIFICATION_ID,
            title: 'LaifOS',
            body: message.trim().slice(0, 120) || 'Toca para abrir LaifOS.',
            channelId: REMINDER_CHANNEL_ID,
            extra: { action: 'gentle-return' },
            schedule: { at: new Date(deps.now().getTime() + 1000) },
          },
        ],
      });
    },
  };
  let changes = Promise.resolve();
  function enqueue(work: () => Promise<void>) {
    const result = changes.then(work);
    changes = result.catch(() => undefined);
    return result;
  }
  return {
    scheduleLocalReminder: (value, prompt) => enqueue(() => service.scheduleLocalReminder(value, prompt)),
    cancelLocalReminder: () => enqueue(() => service.cancelLocalReminder()),
    sendLocalTest: service.sendLocalTest,
    async scheduleTimerAlert(fireAtMs: number, title: string, body: string) {
      if (fireAtMs <= deps.now().getTime() + 1000) return;
      const notifications = await deps.loadNotifications();
      const status = await notifications.checkPermissions();
      if (status.display !== 'granted') return;
      await notifications.createChannel({
        id: TIMER_CHANNEL_ID,
        name: 'Avisos de entreno',
        description: 'Aviso al terminar un descanso o temporizador con pantalla apagada.',
        importance: 3,
      });
      await notifications.cancel({ notifications: [{ id: TIMER_NOTIFICATION_ID }] });
      await notifications.schedule({
        notifications: [{
          id: TIMER_NOTIFICATION_ID,
          title: title.slice(0, 80) || 'LaifOS',
          body: body.slice(0, 120) || 'Listo para la siguiente fase.',
          channelId: TIMER_CHANNEL_ID,
          schedule: { at: new Date(fireAtMs), allowWhileIdle: true },
        }],
      });
    },
    async cancelTimerAlert() {
      const notifications = await deps.loadNotifications();
      await notifications.cancel({ notifications: [{ id: TIMER_NOTIFICATION_ID }] });
    },
  };
}
