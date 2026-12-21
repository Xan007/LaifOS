import { Hono } from "hono";
import { DEFAULT_KDF_PARAMS, toBase64Url, utf8Encode } from "@laifos/crypto";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.ts";
import { consumeFactor } from "../security/factor.ts";
import { allowAttempt } from "../security/rate-limit.ts";
import {
  generateServerSalt,
  generateSessionToken,
  hashAuthVerifier,
  normalizeAccountKey,
  verifyAuthVerifier,
} from "../security/server-crypto.ts";
import type { AppVariables, Env, VaultRow } from "../types.ts";

const SESSION_TTL_DAYS = 30;
const SEALED_TOKEN_TTL_DAYS = 180;

const paramsSchema = z.object({
  accountKey: z.string().trim().min(2).max(120),
});

const registerSchema = z.object({
  accountKey: z.string().trim().min(2).max(120),
  vaultId: z.string().uuid(),
  salt: z.string().regex(/^[A-Za-z0-9_-]{22,256}$/),
  kdfParams: z.object({
    v: z.literal(1),
    alg: z.literal("argon2id"),
    memorySize: z.number().int().min(8).max(262_144),
    iterations: z.number().int().min(1).max(16),
    parallelism: z.number().int().min(1).max(16),
  }).refine(p => p.memorySize >= 8*p.parallelism && p.memorySize*p.iterations <= 1048576),
  sealedBoxPublicKey: z.string().min(32).max(4096),
  authVerifier: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  deviceId: z.string().min(2).max(128).default("device"),
  deviceLabel: z.string().min(1).max(80).default("Dispositivo"),
});

const loginSchema = z.object({
  accountKey: z.string().trim().min(2).max(120),
  authVerifier: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  totpCode: z.string().max(32).optional(),
  recoveryCode: z.string().max(32).optional(),
  deviceId: z.string().min(2).max(128).default("device"),
  deviceLabel: z.string().min(1).max(80).default("Dispositivo"),
});

function futureIso(days: number): string {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
}

function clientIp(c: { req: { header: (name: string) => string | undefined } }): string {
  return c.req.header("cf-connecting-ip") ?? "local";
}

async function createSessionRow(
  db: D1Database,
  vaultId: string,
  deviceId: string,
  deviceLabel: string,
  scope: "full" | "sealed_only",
): Promise<{ sessionId: string; token: string; expiresAt: string }> {
  const sessionId = crypto.randomUUID();
  const { token, tokenHash } = await generateSessionToken();
  const now = new Date().toISOString();
  const expiresAt = futureIso(scope === "full" ? SESSION_TTL_DAYS : SEALED_TOKEN_TTL_DAYS);

  await db
    .prepare(
      "INSERT INTO sessions (session_id, vault_id, device_id, device_label, scope, token_hash, expires_at, last_seen_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(sessionId, vaultId, deviceId, deviceLabel, scope, tokenHash, expiresAt, now, now)
    .run();

  return { sessionId, token, expiresAt };
}

export const authRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

authRoutes.post("/params", async (c) => {
  const parsed = paramsSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "INVALID_INPUT", message: "Invalid accountKey." }, 400);
  }
  const accountKey = normalizeAccountKey(parsed.data.accountKey);
  if (!await allowAttempt(c.env.DB, "params:" + clientIp(c))) return c.json({error:"RATE_LIMITED"},429);
  const vault = await c.env.DB.prepare("SELECT salt, kdf_params_json FROM vaults WHERE account_key = ?")
    .bind(accountKey).first<Pick<VaultRow,"salt" | "kdf_params_json">>();
  const key = await crypto.subtle.importKey("raw", utf8Encode(c.env.SERVER_ENC_KEY),
    {name:"HMAC", hash:"SHA-256"}, false, ["sign"]);
  const digest = await crypto.subtle.sign("HMAC",key,utf8Encode("params|" + accountKey));
  return c.json({
    salt: vault ? registerSchema.shape.salt.parse(vault.salt) : toBase64Url(new Uint8Array(digest,0,16)),
    kdfParams: vault ? registerSchema.shape.kdfParams.parse(JSON.parse(vault.kdf_params_json)) : DEFAULT_KDF_PARAMS,
  });
});

authRoutes.post("/register", async (c) => {
  const parsed = registerSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "INVALID_INPUT", message: "Invalid registration payload." }, 400);
  }

  const accountKey = normalizeAccountKey(parsed.data.accountKey);
  if (!await allowAttempt(c.env.DB, "register:" + clientIp(c))) return c.json({error:"RATE_LIMITED"},429);
  const serverSalt = generateServerSalt();
  const authVerifierHash = await hashAuthVerifier(parsed.data.authVerifier, serverSalt);
  const now = new Date().toISOString();

  const inserted = await c.env.DB.prepare(
    "INSERT OR IGNORE INTO vaults (vault_id, account_key, salt, kdf_params_json, sealed_box_public_key_json, auth_verifier_hash, server_salt, totp_enabled, created_at, updated_at) SELECT ?, ?, ?, ?, ?, ?, ?, 0, ?, ? WHERE ? = 0 OR NOT EXISTS (SELECT 1 FROM vaults)",
  )
    .bind(
      parsed.data.vaultId,
      accountKey,
      parsed.data.salt,
      JSON.stringify(parsed.data.kdfParams),
      JSON.stringify(parsed.data.sealedBoxPublicKey),
      authVerifierHash,
      serverSalt,
      now,
      now,
      Number(c.env.SINGLE_USER_MODE === "true"),
    )
    .run();
  if (inserted.meta.changes !== 1) return c.json({error:"REGISTRATION_UNAVAILABLE"}, c.env.SINGLE_USER_MODE === "true" ? 403 : 409);

  const fullSession = await createSessionRow(
    c.env.DB,
    parsed.data.vaultId,
    parsed.data.deviceId,
    parsed.data.deviceLabel,
    "full",
  );
  const sealedSession = await createSessionRow(
    c.env.DB,
    parsed.data.vaultId,
    parsed.data.deviceId,
    `${parsed.data.deviceLabel} (sellado)`,
    "sealed_only",
  );

  return c.json(
    {
      token: fullSession.token,
      sessionId: fullSession.sessionId,
      expiresAt: fullSession.expiresAt,
      sealedUploadToken: sealedSession.token,
      vaultMeta: {
        vaultId: parsed.data.vaultId,
        accountKey,
        salt: parsed.data.salt,
        kdfParams: parsed.data.kdfParams,
        sealedBoxPublicKey: parsed.data.sealedBoxPublicKey,
        totpEnabled: false,
      },
    },
    201,
  );
});

authRoutes.post("/login", async (c) => {
  const parsed = loginSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "INVALID_INPUT", message: "Invalid login payload." }, 400);
  }

  const accountKey = normalizeAccountKey(parsed.data.accountKey);
  if (!await allowAttempt(c.env.DB, "login:" + accountKey) ||
      !await allowAttempt(c.env.DB, "ip:" + clientIp(c))) {
    c.header("Retry-After", "300");
    return c.json({error:"RATE_LIMITED"},429);
  }

  const vault = await c.env.DB.prepare(
    "SELECT vault_id, account_key, salt, kdf_params_json, sealed_box_public_key_json, auth_verifier_hash, server_salt, totp_enabled, totp_secret_enc, recovery_codes_hash_json FROM vaults WHERE account_key = ?",
  )
    .bind(accountKey)
    .first<VaultRow>();

  if (!vault) {
    await hashAuthVerifier(parsed.data.authVerifier, generateServerSalt());
    return c.json({ error: "INVALID_CREDENTIALS", message: "Invalid credentials." }, 401);
  }

  const verifierValid = await verifyAuthVerifier(
    parsed.data.authVerifier,
    vault.server_salt,
    vault.auth_verifier_hash,
  );
  if (!verifierValid) {
    return c.json({ error: "INVALID_CREDENTIALS", message: "Invalid credentials." }, 401);
  }

  if (vault.totp_enabled !== 0 && !await consumeFactor(c.env, vault, parsed.data)) {
    return c.json({error:"TOTP_REQUIRED"},401);
  }

  const fullSession = await createSessionRow(
    c.env.DB,
    vault.vault_id,
    parsed.data.deviceId,
    parsed.data.deviceLabel,
    "full",
  );
  const sealedSession = await createSessionRow(
    c.env.DB,
    vault.vault_id,
    parsed.data.deviceId,
    `${parsed.data.deviceLabel} (sellado)`,
    "sealed_only",
  );

  return c.json({
    token: fullSession.token,
    sessionId: fullSession.sessionId,
    expiresAt: fullSession.expiresAt,
    sealedUploadToken: sealedSession.token,
    vaultMeta: {
      vaultId: vault.vault_id,
      accountKey: vault.account_key,
      salt: vault.salt,
      kdfParams: registerSchema.shape.kdfParams.parse(JSON.parse(vault.kdf_params_json)),
      sealedBoxPublicKey: registerSchema.shape.sealedBoxPublicKey.parse(JSON.parse(vault.sealed_box_public_key_json)),
      totpEnabled: vault.totp_enabled === 1,
    },
  });
});

authRoutes.post("/rotate-verifier", requireAuth(), (c) =>
  c.json({error:"FULL_REKEY_REQUIRED"},409));

authRoutes.get("/sessions", requireAuth(["full"]), async (c) => {
  const session = c.get("session");
  const result = await c.env.DB.prepare(
    "SELECT session_id, device_id, device_label, scope, last_seen_at, created_at, expires_at FROM sessions WHERE vault_id = ? AND scope = 'full' ORDER BY last_seen_at DESC",
  )
    .bind(session.vaultId)
    .all<{
      session_id: string;
      device_id: string;
      device_label: string;
      scope: string;
      last_seen_at: string;
      created_at: string;
      expires_at: string;
    }>();

  return c.json({
    sessions: result.results.map((s) => ({
      sessionId: s.session_id,
      deviceId: s.device_id,
      deviceLabel: s.device_label,
      lastSeenAt: s.last_seen_at,
      createdAt: s.created_at,
      expiresAt: s.expires_at,
      isCurrent: s.session_id === session.sessionId,
    })),
  });
});

authRoutes.delete("/sessions/:sessionId", requireAuth(["full"]), async (c) => {
  const session = c.get("session");
  const targetId = c.req.param("sessionId");
  await c.env.DB.prepare("DELETE FROM sessions WHERE device_id = (SELECT device_id FROM sessions WHERE session_id = ? AND vault_id = ?) AND vault_id = ?")
    .bind(targetId, session.vaultId, session.vaultId)
    .run();
  return c.json({ ok: true });
});

authRoutes.post("/logout", requireAuth(["full"]), async (c) => {
  const session = c.get("session");
  await c.env.DB.prepare("DELETE FROM sessions WHERE device_id = (SELECT device_id FROM sessions WHERE session_id = ? AND vault_id = ?) AND vault_id = ?")
    .bind(session.sessionId, session.vaultId, session.vaultId)
    .run();
  return c.json({ ok: true });
});
