import { Hono } from "hono";
import { buildOtpAuthUri, generateTotpSecret, matchTotpStep } from "@laifos/crypto";
import { allowAttempt } from "../security/rate-limit.ts";
import { consumeFactor } from "../security/factor.ts";
import { z } from "zod";
import { requireAuth } from "../middleware/auth.ts";
import {
  hashToken,
  encryptTotpSecret,
  generateRecoveryCodes,
  hashRecoveryCode,
  verifyAuthVerifier,
} from "../security/server-crypto.ts";
import type { AppVariables, Env, VaultRow } from "../types.ts";

const verifySchema = z.object({
  secret: z.string().regex(/^[A-Z2-7]{32}$/),
  code: z.string().regex(/^\d{6}$/),
});

const disableSchema = z.object({
  authVerifier: z.string().min(20).max(256),
  totpCode: z.string().max(32).optional(),
  recoveryCode: z.string().max(32).optional(),
});

export const totpRoutes = new Hono<{ Bindings: Env; Variables: AppVariables }>();

totpRoutes.use("*", requireAuth(["full"]));

totpRoutes.use("*", async (c, next) => {
  if (!(await allowAttempt(c.env.DB, "factor:" + c.get("session").vaultId)))
    return c.json({ error: "RATE_LIMITED" }, 429);
  await next();
});

totpRoutes.post("/setup", async (c) => {
  const session = c.get("session");
  const vault = await c.env.DB.prepare("SELECT account_key FROM vaults WHERE vault_id = ? AND totp_enabled = 0")
    .bind(session.vaultId)
    .first<Pick<VaultRow, "account_key">>();

  if (!vault) {
    return c.json({ error: "NOT_FOUND", message: "Vault not found." }, 404);
  }

  const secret = generateTotpSecret(20);
  const otpauthUri = buildOtpAuthUri({
    secret,
    issuer: "LaifOS",
    accountName: vault.account_key,
  });

  await c.env.DB.prepare(
    "UPDATE sessions SET pending_totp_hash = ?, pending_until = ? WHERE session_id = ? AND vault_id = ?",
  )
    .bind(await hashToken(secret), Date.now() + 300000, session.sessionId, session.vaultId)
    .run();
  return c.json({ secret, otpauthUri });
});

totpRoutes.post("/verify", async (c) => {
  const parsed = verifySchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "INVALID_INPUT", message: "Invalid TOTP verification payload." }, 400);
  }

  const valid = await matchTotpStep(parsed.data.secret, parsed.data.code);
  if (valid === null) {
    return c.json({ error: "INVALID_TOTP", message: "Incorrect 6-digit code." }, 400);
  }

  const session = c.get("session");
  const encryptedSecret = await encryptTotpSecret(parsed.data.secret, c.env.SERVER_ENC_KEY, session.vaultId);
  const recoveryCodes = generateRecoveryCodes(8);
  const recoveryHashes = await Promise.all(recoveryCodes.map((code) => hashRecoveryCode(code)));
  const now = new Date().toISOString();

  const enabled = await c.env.DB.prepare(
    `UPDATE vaults SET totp_enabled = 1, totp_secret_enc = ?,
    recovery_codes_hash_json = ?, updated_at = ?, last_totp_step = ?
    WHERE vault_id = ? AND totp_enabled = 0 AND EXISTS (
      SELECT 1 FROM sessions WHERE vault_id = vaults.vault_id AND session_id = ?
      AND pending_totp_hash = ? AND pending_until > ?)`,
  )
    .bind(
      encryptedSecret,
      JSON.stringify(recoveryHashes),
      now,
      valid,
      session.vaultId,
      session.sessionId,
      await hashToken(parsed.data.secret),
      Date.now(),
    )
    .run();
  if (enabled.meta.changes !== 1) return c.json({ error: "INVALID_SETUP" }, 409);
  await c.env.DB.prepare("UPDATE sessions SET pending_totp_hash = NULL, pending_until = NULL WHERE vault_id = ?")
    .bind(session.vaultId)
    .run();

  return c.json({ enabled: true, recoveryCodes });
});

totpRoutes.post("/disable", async (c) => {
  const parsed = disableSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) {
    return c.json({ error: "INVALID_INPUT", message: "Invalid disable payload." }, 400);
  }

  const session = c.get("session");
  const vault = await c.env.DB.prepare(
    "SELECT vault_id, auth_verifier_hash, server_salt, totp_enabled, totp_secret_enc, recovery_codes_hash_json FROM vaults WHERE vault_id = ?",
  )
    .bind(session.vaultId)
    .first<VaultRow>();

  if (!vault) {
    return c.json({ error: "NOT_FOUND", message: "Vault not found." }, 404);
  }

  const verifierOk = await verifyAuthVerifier(
    parsed.data.authVerifier,
    vault.server_salt,
    vault.auth_verifier_hash,
  );
  if (!verifierOk) {
    return c.json({ error: "INVALID_CREDENTIALS", message: "Invalid password verifier." }, 401);
  }

  if (!(await consumeFactor(c.env, vault, parsed.data))) return c.json({ error: "INVALID_TOTP" }, 401);
  const disabled = await c.env.DB.prepare(
    `UPDATE vaults SET totp_enabled = 0, totp_secret_enc = NULL,
    recovery_codes_hash_json = NULL, updated_at = ?, last_totp_step = -1
    WHERE vault_id = ? AND totp_secret_enc = ?`,
  )
    .bind(new Date().toISOString(), session.vaultId, vault.totp_secret_enc)
    .run();
  if (disabled.meta.changes !== 1) return c.json({ error: "INVALID_TOTP" }, 401);

  return c.json({ enabled: false });
});
