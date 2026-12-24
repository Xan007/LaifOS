import {
  bytesEqual,
  decryptPayload,
  fromBase64Url,
  matchTotpStep,
  sha256,
  toBase64Url,
  utf8Decode,
  utf8Encode,
} from "@laifos/crypto";
import { z } from "zod";
import type { Env, VaultRow } from "../types.ts";
import { hashOpaqueId, isValidSecret } from "./split-key.ts";

const PBKDF2_ITERATIONS = 100_000;
const VERIFIER_HASH_BITS = 256;

export function normalizeAccountKey(raw: string): string {
  return raw.trim().toLowerCase();
}

export async function verifyVaultAuthVerifier(
  authVerifierBase64: string,
  serverSaltBase64: string,
  expectedHashBase64: string,
): Promise<boolean> {
  try {
    const verifierBytes = fromBase64Url(authVerifierBase64);
    const saltBytes = fromBase64Url(serverSaltBase64);
    const keyMaterial = await crypto.subtle.importKey("raw", verifierBytes, "PBKDF2", false, [
      "deriveBits",
    ]);
    const derived = await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        hash: "SHA-256",
        salt: saltBytes,
        iterations: PBKDF2_ITERATIONS,
      },
      keyMaterial,
      VERIFIER_HASH_BITS,
    );
    const candidate = new Uint8Array(derived);
    const expected = fromBase64Url(expectedHashBase64);
    return bytesEqual(candidate, expected);
  } catch {
    return false;
  }
}

async function decryptTotpSecret(
  encryptedJson: string,
  serverEncKey: string,
  vaultId: string,
): Promise<string> {
  if (!isValidSecret(serverEncKey)) throw new Error("Invalid SERVER_ENC_KEY.");
  const digest = await sha256(utf8Encode(serverEncKey));
  const key = await crypto.subtle.importKey("raw", digest, { name: "AES-GCM", length: 256 }, false, [
    "decrypt",
  ]);
  const envelope = z
    .object({
      v: z.literal(1),
      alg: z.literal("AES-256-GCM"),
      iv: z.string().length(16),
      ct: z.string().min(22),
    })
    .parse(JSON.parse(encryptedJson));
  const bytes = await decryptPayload(key, envelope, `laifos-totp|${vaultId}`);
  return utf8Decode(bytes);
}

/** Verifies TOTP factor if the owner vault has 2FA enabled. */
export async function verifyOwnerTotp(
  env: Env,
  vault: VaultRow,
  totpCode?: string,
): Promise<boolean> {
  if (vault.totp_enabled === 0) return true;
  if (!vault.totp_secret_enc || !totpCode?.trim()) return false;
  const secret = await decryptTotpSecret(vault.totp_secret_enc, env.SERVER_ENC_KEY, vault.vault_id);
  const step = await matchTotpStep(secret, totpCode.trim());
  if (step === null) return false;
  const result = await env.DB.prepare(
    "UPDATE vaults SET last_totp_step = ? WHERE vault_id = ? AND totp_secret_enc = ? AND last_totp_step < ?",
  )
    .bind(step, vault.vault_id, vault.totp_secret_enc, step)
    .run();
  return result.meta.changes === 1;
}

/** Checks constant-time whether `vaultId` matches the configured `MCP_OWNER_VAULT_ID`. */
export function isOwnerVault(env: Env, vaultId: string): boolean {
  const expected = env.MCP_OWNER_VAULT_ID?.trim();
  if (!expected || !vaultId) return false;
  const a = utf8Encode(vaultId);
  const b = utf8Encode(expected);
  return bytesEqual(a, b);
}

/**
 * Verifies a normal LaifOS PWA Bearer session token (`sessions` table) and
 * returns `{ vaultId, sessionId, isOwner }` for the Settings MCP panel.
 */
export async function authenticateLaifosSession(
  env: Env,
  authHeader: string | undefined,
): Promise<{ vaultId: string; sessionId: string; isOwner: boolean } | null> {
  if (!authHeader?.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token || token.length < 16 || token.length > 256) return null;
  const tokenHash = await hashOpaqueId(token);
  const now = new Date().toISOString();
  const row = await env.DB.prepare(
    "SELECT session_id, vault_id, scope, expires_at FROM sessions WHERE token_hash = ? AND scope = 'full' AND expires_at > ?",
  )
    .bind(tokenHash, now)
    .first<{ session_id: string; vault_id: string; scope: string; expires_at: string }>();
  if (!row) return null;
  return {
    vaultId: row.vault_id,
    sessionId: row.session_id,
    isOwner: isOwnerVault(env, row.vault_id),
  };
}

export async function fakeSaltForUnknownAccount(serverEncKey: string, accountKey: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    utf8Encode(serverEncKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, utf8Encode("mcp-params|" + accountKey));
  return toBase64Url(new Uint8Array(digest, 0, 16));
}
