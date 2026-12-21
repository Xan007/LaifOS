import { sendWebPushNotification } from "./security/web-push-crypto.ts";
import type { Env } from "./types.ts";

export interface ScheduledPushRow {
  id: string;
  endpoint: string;
  subscription_json: string;
  timezone: string;
  mode: "inactivity" | "daily" | "both";
  preferred_hour: number;
  inactivity_days: number;
  custom_message: string;
  last_seen_at: string;
  last_notified_at: string | null;
}

const COOLDOWN_MS = 20 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

export function getLocalHour(now: Date, timeZone: string): number | null {
  try {
    const formatted = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hour: "numeric",
      hourCycle: "h23",
    }).format(now);
    const parsed = Number.parseInt(formatted, 10);
    return Number.isInteger(parsed) && parsed >= 0 && parsed <= 23 ? parsed : null;
  } catch {
    return null;
  }
}

export function shouldNotifySubscription(row: ScheduledPushRow, now: Date): boolean {
  const localHour = getLocalHour(now, row.timezone);
  if (localHour === null || localHour !== row.preferred_hour) {
    return false;
  }

  const nowMs = now.getTime();
  if (row.last_notified_at) {
    const lastNotifiedMs = Date.parse(row.last_notified_at);
    if (Number.isFinite(lastNotifiedMs) && nowMs - lastNotifiedMs < COOLDOWN_MS) {
      return false;
    }
  }

  if (row.mode === "daily" || row.mode === "both") {
    return true;
  }

  const lastSeenMs = Date.parse(row.last_seen_at);
  if (!Number.isFinite(lastSeenMs)) {
    return false;
  }
  return nowMs - lastSeenMs >= row.inactivity_days * DAY_MS;
}

export async function runPushRemindersCron(
  env: Env,
  now = new Date(),
): Promise<{ checked: number; sent: number; pruned: number }> {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = env.VAPID_PRIVATE_KEY?.trim();
  const subject = env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) {
    return { checked: 0, sent: 0, pruned: 0 };
  }

  const { results } = await env.DB.prepare(
    `SELECT id, endpoint, subscription_json, timezone, mode, preferred_hour,
            inactivity_days, custom_message, last_seen_at, last_notified_at
     FROM push_subscriptions`,
  ).all<ScheduledPushRow>();

  let sent = 0;
  let pruned = 0;
  const nowIso = now.toISOString();

  for (const row of results) {
    if (!shouldNotifySubscription(row, now)) continue;
    let sub: { endpoint: string; keys: { p256dh: string; auth: string } };
    try {
      sub = JSON.parse(row.subscription_json);
    } catch {
      continue;
    }

    const outcome = await sendWebPushNotification({
      endpoint: sub.endpoint,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
      payload: {
        title: "LaifOS",
        body: row.custom_message,
        url: "/?return=gentle",
      },
      publicKey,
      privateKey,
      subject,
    });

    if (outcome.expired) {
      await env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?1").bind(row.id).run();
      pruned++;
    } else if (outcome.ok) {
      await env.DB.prepare(
        "UPDATE push_subscriptions SET last_notified_at = ?1, updated_at = ?1 WHERE id = ?2",
      )
        .bind(nowIso, row.id)
        .run();
      sent++;
    }
  }

  return { checked: results.length, sent, pruned };
}
