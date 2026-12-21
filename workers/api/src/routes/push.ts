import { Hono } from "hono";
import { z } from "zod";
import { hashDeviceToken, sendWebPushNotification } from "../security/web-push-crypto.ts";
import type { AppVariables, Env } from "../types.ts";

export const DEFAULT_REMINDER_MESSAGE = "Hola, aquí anda tu bóveda. Sin afán.";

const modeSchema = z.enum(["inactivity", "daily", "both"]);

const subscriptionSchema = z.object({
  endpoint: z.string().url().refine((u) => u.startsWith("https://"), "HTTPS required"),
  keys: z.object({
    p256dh: z.string().min(16).max(256),
    auth: z.string().min(8).max(128),
  }),
});

const subscribeSchema = z.object({
  deviceToken: z.string().min(16).max(256),
  subscription: subscriptionSchema,
  timezone: z.string().min(1).max(64).refine((tz) => {
    try {
      Intl.DateTimeFormat(undefined, { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  }, "INVALID_TIMEZONE"),
  mode: modeSchema,
  preferredHour: z.number().int().min(0).max(23),
  inactivityDays: z.number().int().min(1).max(30),
  customMessage: z.string().trim().min(1).max(120).optional(),
});

const tokenBodySchema = z.object({
  deviceToken: z.string().min(16).max(256),
});

interface PushSubscriptionRow {
  id: string;
  subscription_json: string;
  custom_message: string;
}

function readBearerToken(header?: string): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match?.[1]?.trim() || null;
}

async function resolveDeviceToken(c: {
  req: { json: () => Promise<unknown>; header: (name: string) => string | undefined };
}): Promise<string | null> {
  const bearer = readBearerToken(c.req.header("Authorization"));
  if (bearer && bearer.length >= 16 && bearer.length <= 256) return bearer;
  const parsed = tokenBodySchema.safeParse(await c.req.json().catch(() => null));
  return parsed.success ? parsed.data.deviceToken : null;
}

export const pushRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

pushRoutes.get("/vapid-public-key", (c) => {
  const publicKey = c.env.VAPID_PUBLIC_KEY?.trim();
  if (!publicKey) {
    return c.json({ error: "PUSH_NOT_CONFIGURED" }, 501);
  }
  return c.json({ publicKey });
});

pushRoutes.post("/subscribe", async (c) => {
  const parsed = subscribeSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "INVALID_SUBSCRIPTION" }, 400);
  }
  const { deviceToken, subscription, timezone, mode, preferredHour, inactivityDays } = parsed.data;
  const customMessage = parsed.data.customMessage?.trim() || DEFAULT_REMINDER_MESSAGE;
  const tokenHash = await hashDeviceToken(deviceToken);
  const now = new Date().toISOString();
  const id = crypto.randomUUID();
  const subscriptionJson = JSON.stringify(subscription);

  await c.env.DB.prepare(
    `INSERT INTO push_subscriptions (
       id, device_token_hash, endpoint, subscription_json, timezone, mode,
       preferred_hour, inactivity_days, custom_message, last_seen_at, created_at, updated_at
     )
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?10, ?10)
     ON CONFLICT(device_token_hash) DO UPDATE SET
       endpoint = excluded.endpoint,
       subscription_json = excluded.subscription_json,
       timezone = excluded.timezone,
       mode = excluded.mode,
       preferred_hour = excluded.preferred_hour,
       inactivity_days = excluded.inactivity_days,
       custom_message = excluded.custom_message,
       last_seen_at = excluded.last_seen_at,
       updated_at = excluded.updated_at`,
  )
    .bind(
      id,
      tokenHash,
      subscription.endpoint,
      subscriptionJson,
      timezone,
      mode,
      preferredHour,
      inactivityDays,
      customMessage,
      now,
    )
    .run();

  return c.json({ ok: true });
});

pushRoutes.delete("/subscribe", async (c) => {
  const deviceToken = await resolveDeviceToken(c);
  if (!deviceToken) {
    return c.json({ error: "INVALID_TOKEN" }, 400);
  }
  const tokenHash = await hashDeviceToken(deviceToken);
  await c.env.DB.prepare("DELETE FROM push_subscriptions WHERE device_token_hash = ?1")
    .bind(tokenHash)
    .run();
  return c.json({ ok: true });
});

pushRoutes.post("/heartbeat", async (c) => {
  const deviceToken = await resolveDeviceToken(c);
  if (!deviceToken) {
    return c.json({ error: "INVALID_TOKEN" }, 400);
  }
  const tokenHash = await hashDeviceToken(deviceToken);
  const now = new Date().toISOString();
  const result = await c.env.DB.prepare(
    "UPDATE push_subscriptions SET last_seen_at = ?1, updated_at = ?1 WHERE device_token_hash = ?2",
  )
    .bind(now, tokenHash)
    .run();
  return c.json({ ok: true, updated: (result.meta.changes ?? 0) > 0 });
});

pushRoutes.post("/test", async (c) => {
  const publicKey = c.env.VAPID_PUBLIC_KEY?.trim();
  const privateKey = c.env.VAPID_PRIVATE_KEY?.trim();
  const subject = c.env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) {
    return c.json({ error: "PUSH_NOT_CONFIGURED" }, 501);
  }
  const deviceToken = await resolveDeviceToken(c);
  if (!deviceToken) {
    return c.json({ error: "INVALID_TOKEN" }, 400);
  }
  const tokenHash = await hashDeviceToken(deviceToken);
  const row = await c.env.DB.prepare(
    "SELECT id, subscription_json, custom_message FROM push_subscriptions WHERE device_token_hash = ?1",
  )
    .bind(tokenHash)
    .first<PushSubscriptionRow>();

  if (!row) {
    return c.json({ error: "SUBSCRIPTION_NOT_FOUND" }, 404);
  }

  let sub: z.infer<typeof subscriptionSchema>;
  try {
    sub = subscriptionSchema.parse(JSON.parse(row.subscription_json));
  } catch {
    return c.json({ error: "CORRUPT_SUBSCRIPTION" }, 500);
  }

  const outcome = await sendWebPushNotification({
    endpoint: sub.endpoint,
    p256dh: sub.keys.p256dh,
    auth: sub.keys.auth,
    payload: {
      title: "LaifOS",
      body: row.custom_message || DEFAULT_REMINDER_MESSAGE,
      url: "/?return=gentle",
    },
    publicKey,
    privateKey,
    subject,
  });

  if (outcome.expired) {
    await c.env.DB.prepare("DELETE FROM push_subscriptions WHERE id = ?1").bind(row.id).run();
    return c.json({ ok: false, expired: true }, 410);
  }
  if (!outcome.ok) {
    return c.json({ ok: false, status: outcome.status }, 502);
  }
  return c.json({ ok: true, sent: 1 });
});
