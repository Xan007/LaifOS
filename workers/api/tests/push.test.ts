import { afterEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.ts";
import { runPushRemindersCron, shouldNotifySubscription } from "../src/push-cron.ts";
import { createVapidAuthHeader } from "../src/security/vapid.ts";
import { encryptWebPushPayload, hashDeviceToken } from "../src/security/web-push-crypto.ts";
import { createTestEnv } from "./mock-env.ts";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function generateVapidKeys() {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  const rawPub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return {
    publicKey: toBase64Url(rawPub),
    privateKey: jwk.d!,
  };
}

async function generateClientPushKeys() {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const rawPub = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const auth = crypto.getRandomValues(new Uint8Array(16));
  return {
    p256dh: toBase64Url(rawPub),
    auth: toBase64Url(auth),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Web Push VAPID & encryption", () => {
  it("generates a valid ES256 VAPID authorization header", async () => {
    const keys = await generateVapidKeys();
    const headers = await createVapidAuthHeader({
      endpoint: "https://fcm.googleapis.com/fcm/send/example-endpoint",
      publicKey: keys.publicKey,
      privateKey: keys.privateKey,
      subject: "mailto:noreply@example.com",
    });

    expect(headers.authorization).toMatch(/^vapid t=[^,]+, k=/);
    expect(headers.cryptoKey).toBe(`p256ecdsa=${keys.publicKey}`);
    expect(headers.ttl).toBe("3600");
  });

  it("rejects malformed VAPID public keys", async () => {
    await expect(
      createVapidAuthHeader({
        endpoint: "https://fcm.googleapis.com/fcm/send/example",
        publicKey: "AQID",
        privateKey: "AAAA",
        subject: "mailto:noreply@example.com",
      }),
    ).rejects.toThrow("INVALID_VAPID_PUBLIC_KEY");
  });

  it("encrypts payload using RFC 8291 aes128gcm header format", async () => {
    const clientKeys = await generateClientPushKeys();
    const plaintext = new TextEncoder().encode(JSON.stringify({ title: "LaifOS", body: "Hola" }));
    const encrypted = await encryptWebPushPayload(plaintext, clientKeys.p256dh, clientKeys.auth);

    // salt (16) + rs (4) + idlen (1) + uncompressed P-256 pubkey (65) + ciphertext + tag (16)
    expect(encrypted.length).toBeGreaterThan(86 + 16);
    expect(new DataView(encrypted.buffer).getUint32(16, false)).toBe(4096);
    expect(encrypted[20]).toBe(65);
    expect(encrypted[21]).toBe(0x04);
  });
});

describe("Web Push routes (Zero-Knowledge standalone)", () => {
  it("returns 501 when VAPID public key is not configured", async () => {
    const { env } = await createTestEnv();
    const app = createApp();
    const res = await app.request("/api/push/vapid-public-key", {}, env);
    expect(res.status).toBe(501);
  });

  it("subscribes, heartbeats, tests, and unsubscribes without vault session", async () => {
    const { env, db } = await createTestEnv();
    const vapid = await generateVapidKeys();
    env.VAPID_PUBLIC_KEY = vapid.publicKey;
    env.VAPID_PRIVATE_KEY = vapid.privateKey;
    env.VAPID_SUBJECT = "mailto:noreply@example.com";

    const app = createApp();
    const clientKeys = await generateClientPushKeys();
    const deviceToken = "device-token-1234567890-abcdef";

    // Public key endpoint
    const keyRes = await app.request("/api/push/vapid-public-key", {}, env);
    expect(keyRes.status).toBe(200);
    expect(await keyRes.json()).toEqual({ publicKey: vapid.publicKey });

    // Subscribe
    const subRes = await app.request(
      "/api/push/subscribe",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deviceToken,
          subscription: {
            endpoint: "https://fcm.googleapis.com/fcm/send/test-1",
            keys: clientKeys,
          },
          timezone: "America/Bogota",
          mode: "inactivity",
          preferredHour: 20,
          inactivityDays: 3,
          customMessage: "Un saludo discreto.",
        }),
      },
      env,
    );
    expect(subRes.status).toBe(200);

    // Heartbeat updates last_seen_at
    const hbRes = await app.request(
      "/api/push/heartbeat",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceToken }),
      },
      env,
    );
    expect(hbRes.status).toBe(200);
    expect(await hbRes.json()).toEqual({ ok: true, updated: true });

    // Test push succeeds
    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 201 }));
    const testRes = await app.request(
      "/api/push/test",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceToken }),
      },
      env,
    );
    expect(testRes.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Expired subscription (410) is automatically deleted
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 410 }));
    const expiredRes = await app.request(
      "/api/push/test",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ deviceToken }),
      },
      env,
    );
    expect(expiredRes.status).toBe(410);
    const tokenHash = await hashDeviceToken(deviceToken);
    const remaining = await db
      .prepare("SELECT id FROM push_subscriptions WHERE device_token_hash = ?1")
      .bind(tokenHash)
      .first();
    expect(remaining).toBeNull();
  });

  it("evaluates cron trigger rules (daily, inactivity, dedup, and 410 pruning)", async () => {
    const { env, db } = await createTestEnv();
    const vapid = await generateVapidKeys();
    env.VAPID_PUBLIC_KEY = vapid.publicKey;
    env.VAPID_PRIVATE_KEY = vapid.privateKey;
    env.VAPID_SUBJECT = "mailto:noreply@example.com";

    const now = new Date("2026-12-21T20:00:00.000Z");
    const fourDaysAgo = new Date("2026-12-17T10:00:00.000Z").toISOString();
    const oneHourAgo = new Date("2026-12-21T19:00:00.000Z").toISOString();
    const clientKeys = await generateClientPushKeys();

    expect(
      shouldNotifySubscription(
        {
          id: "1",
          endpoint: "https://fcm.googleapis.com/fcm/send/a",
          subscription_json: "{}",
          timezone: "UTC",
          mode: "daily",
          preferred_hour: 20,
          inactivity_days: 3,
          custom_message: "Hola",
          last_seen_at: now.toISOString(),
          last_notified_at: null,
        },
        now,
      ),
    ).toBe(true);

    expect(
      shouldNotifySubscription(
        {
          id: "2",
          endpoint: "https://fcm.googleapis.com/fcm/send/b",
          subscription_json: "{}",
          timezone: "UTC",
          mode: "inactivity",
          preferred_hour: 20,
          inactivity_days: 3,
          custom_message: "Hola",
          last_seen_at: oneHourAgo,
          last_notified_at: null,
        },
        now,
      ),
    ).toBe(false);

    expect(
      shouldNotifySubscription(
        {
          id: "3",
          endpoint: "https://fcm.googleapis.com/fcm/send/c",
          subscription_json: "{}",
          timezone: "UTC",
          mode: "both",
          preferred_hour: 20,
          inactivity_days: 3,
          custom_message: "Hola",
          last_seen_at: fourDaysAgo,
          last_notified_at: oneHourAgo,
        },
        now,
      ),
    ).toBe(false);

    await db
      .prepare(
        `INSERT INTO push_subscriptions (
           id, device_token_hash, endpoint, subscription_json, timezone, mode,
           preferred_hour, inactivity_days, custom_message, last_seen_at, created_at, updated_at
         ) VALUES (?1, ?2, ?3, ?4, 'UTC', 'inactivity', 20, 3, 'Hola', ?5, ?5, ?5)`,
      )
      .bind(
        "sub-due",
        await hashDeviceToken("token-due-1234567890"),
        "https://fcm.googleapis.com/fcm/send/due",
        JSON.stringify({ endpoint: "https://fcm.googleapis.com/fcm/send/due", keys: clientKeys }),
        fourDaysAgo,
      )
      .run();

    const fetchMock = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 410 }));
    const summary = await runPushRemindersCron(env, now);
    expect(summary).toEqual({ checked: 1, sent: 0, pruned: 1 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const left = await db.prepare("SELECT COUNT(*) as count FROM push_subscriptions").first<{ count: number }>();
    expect(left?.count).toBe(0);
  });
});
