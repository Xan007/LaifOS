import { defaultServer } from '../sync/connection';

export type ReminderMode = 'inactivity' | 'daily' | 'both';

export interface ReminderConfig {
  enabled: boolean;
  workerUrl: string;
  deviceToken: string;
  mode: ReminderMode;
  preferredHour: number;
  inactivityDays: number;
  customMessage: string;
}

export const DEFAULT_REMINDER_MESSAGE = 'Hola, aquí anda tu bóveda. Sin afán.';
const STORAGE_KEY = 'laifos:push-reminders:v1';

function generateDeviceToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(24));
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padded = base64String.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (base64String.length % 4)) % 4);
  const raw = atob(padded);
  const buffer = new ArrayBuffer(raw.length);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export function resolveReminderWorkerUrl(override?: string): string {
  const candidate = (override ?? defaultServer).trim().replace(/\/+$/, '');
  return candidate;
}

export function loadReminderConfig(): ReminderConfig {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ReminderConfig>;
      return {
        enabled: Boolean(parsed.enabled),
        workerUrl: typeof parsed.workerUrl === 'string' ? parsed.workerUrl : resolveReminderWorkerUrl(),
        deviceToken: typeof parsed.deviceToken === 'string' && parsed.deviceToken.length >= 16
          ? parsed.deviceToken
          : generateDeviceToken(),
        mode: parsed.mode === 'daily' || parsed.mode === 'both' || parsed.mode === 'inactivity'
          ? parsed.mode
          : 'inactivity',
        preferredHour: typeof parsed.preferredHour === 'number' && parsed.preferredHour >= 0 && parsed.preferredHour <= 23
          ? Math.floor(parsed.preferredHour)
          : 20,
        inactivityDays: typeof parsed.inactivityDays === 'number' && parsed.inactivityDays >= 1 && parsed.inactivityDays <= 30
          ? Math.floor(parsed.inactivityDays)
          : 3,
        customMessage: typeof parsed.customMessage === 'string' && parsed.customMessage.trim()
          ? parsed.customMessage.trim().slice(0, 120)
          : DEFAULT_REMINDER_MESSAGE,
      };
    }
  } catch {
    // ignore storage parse error
  }
  return {
    enabled: false,
    workerUrl: resolveReminderWorkerUrl(),
    deviceToken: generateDeviceToken(),
    mode: 'inactivity',
    preferredHour: 20,
    inactivityDays: 3,
    customMessage: DEFAULT_REMINDER_MESSAGE,
  };
}

export function saveReminderConfig(config: ReminderConfig): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}

export function pushSupportStatus(): { supported: boolean; reason?: string } {
  if (typeof window === 'undefined') return { supported: false, reason: 'Entorno sin navegador.' };
  if (!('serviceWorker' in navigator)) return { supported: false, reason: 'Este navegador no soporta Service Workers.' };
  if (!('PushManager' in window)) return { supported: false, reason: 'Este navegador no soporta Web Push.' };
  if (!('Notification' in window)) return { supported: false, reason: 'Este navegador no soporta notificaciones.' };
  return { supported: true };
}

async function fetchVapidPublicKey(workerUrl: string): Promise<string> {
  const res = await fetch(`${workerUrl}/api/push/vapid-public-key`, {
    method: 'GET',
    credentials: 'omit',
    cache: 'no-store',
  });
  if (res.status === 501) {
    throw new Error('El Worker todavía no tiene configuradas las claves VAPID.');
  }
  if (!res.ok) {
    throw new Error('No se pudo obtener la clave pública VAPID del Worker.');
  }
  const data = (await res.json()) as { publicKey?: string };
  if (!data.publicKey?.trim()) {
    throw new Error('La respuesta del Worker no incluyó una clave VAPID válida.');
  }
  return data.publicKey.trim();
}

export async function enablePushReminders(config: ReminderConfig): Promise<ReminderConfig> {
  const support = pushSupportStatus();
  if (!support.supported) throw new Error(support.reason ?? 'Notificaciones no disponibles.');

  const workerUrl = resolveReminderWorkerUrl(config.workerUrl);
  if (!workerUrl) {
    throw new Error('Configura primero la URL de tu Cloudflare Worker.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('Permiso de notificaciones denegado en este navegador.');
  }

  const vapidPublicKey = await fetchVapidPublicKey(workerUrl);
  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  const subJson = subscription.toJSON();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const nextConfig: ReminderConfig = {
    ...config,
    enabled: true,
    workerUrl,
  };

  const res = await fetch(`${workerUrl}/api/push/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    body: JSON.stringify({
      deviceToken: nextConfig.deviceToken,
      subscription: {
        endpoint: subJson.endpoint,
        keys: subJson.keys,
      },
      timezone,
      mode: nextConfig.mode,
      preferredHour: nextConfig.preferredHour,
      inactivityDays: nextConfig.inactivityDays,
      customMessage: nextConfig.customMessage.trim() || DEFAULT_REMINDER_MESSAGE,
    }),
  });

  if (!res.ok) {
    throw new Error('No se pudo guardar la suscripción en el Worker.');
  }
  saveReminderConfig(nextConfig);
  return nextConfig;
}

export async function updatePushPreferences(config: ReminderConfig): Promise<ReminderConfig> {
  saveReminderConfig(config);
  if (!config.enabled) return config;
  const workerUrl = resolveReminderWorkerUrl(config.workerUrl);
  if (!workerUrl) return config;
  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return config;
  const subJson = subscription.toJSON();
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const res = await fetch(`${workerUrl}/api/push/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    body: JSON.stringify({
      deviceToken: config.deviceToken,
      subscription: {
        endpoint: subJson.endpoint,
        keys: subJson.keys,
      },
      timezone,
      mode: config.mode,
      preferredHour: config.preferredHour,
      inactivityDays: config.inactivityDays,
      customMessage: config.customMessage.trim() || DEFAULT_REMINDER_MESSAGE,
    }),
  });
  if (!res.ok) {
    throw new Error('No se pudieron actualizar las preferencias en el Worker.');
  }
  return config;
}

export async function disablePushReminders(config: ReminderConfig): Promise<ReminderConfig> {
  const workerUrl = resolveReminderWorkerUrl(config.workerUrl);
  if (workerUrl) {
    await fetch(`${workerUrl}/api/push/subscribe`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'omit',
      body: JSON.stringify({ deviceToken: config.deviceToken }),
    }).catch(() => undefined);
  }
  if ('serviceWorker' in navigator) {
    const registration = await navigator.serviceWorker.ready.catch(() => null);
    const subscription = await registration?.pushManager.getSubscription().catch(() => null);
    await subscription?.unsubscribe().catch(() => undefined);
  }
  const nextConfig: ReminderConfig = { ...config, enabled: false };
  saveReminderConfig(nextConfig);
  return nextConfig;
}

export async function sendPushHeartbeat(): Promise<void> {
  const config = loadReminderConfig();
  if (!config.enabled || !navigator.onLine) return;
  const workerUrl = resolveReminderWorkerUrl(config.workerUrl);
  if (!workerUrl) return;
  await fetch(`${workerUrl}/api/push/heartbeat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    body: JSON.stringify({ deviceToken: config.deviceToken }),
  }).catch(() => undefined);
}

export async function sendPushTest(config: ReminderConfig): Promise<void> {
  const workerUrl = resolveReminderWorkerUrl(config.workerUrl);
  if (!workerUrl) {
    throw new Error('Configura primero la URL de tu Cloudflare Worker.');
  }
  const res = await fetch(`${workerUrl}/api/push/test`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'omit',
    body: JSON.stringify({ deviceToken: config.deviceToken }),
  });
  if (res.status === 501) {
    throw new Error('El Worker todavía no tiene configuradas las claves VAPID.');
  }
  if (res.status === 410) {
    throw new Error('La suscripción expiró. Desactiva y vuelve a activar los recordatorios.');
  }
  if (res.status === 404) {
    throw new Error('Activa los recordatorios primero para registrar este dispositivo.');
  }
  if (!res.ok) {
    throw new Error('No se pudo enviar el aviso de prueba.');
  }
}
