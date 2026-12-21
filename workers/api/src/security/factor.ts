import { matchTotpStep } from "@laifos/crypto";
import type { Env, VaultRow } from "../types.ts";
import { consumeRecoveryCode, decryptTotpSecret } from "./server-crypto.ts";

export async function consumeFactor(
  env: Env,
  vault: VaultRow,
  input: { totpCode?: string; recoveryCode?: string },
) {
  if (vault.totp_enabled !== 1 || !vault.totp_secret_enc) return false;
  if (input.totpCode && !input.recoveryCode) {
    const secret = await decryptTotpSecret(vault.totp_secret_enc, env.SERVER_ENC_KEY, vault.vault_id);
    const step = await matchTotpStep(secret, input.totpCode);
    if (step === null) return false;
    const result = await env.DB.prepare(
      `UPDATE vaults SET last_totp_step = ?
      WHERE vault_id = ? AND totp_secret_enc = ? AND last_totp_step < ?`,
    )
      .bind(step, vault.vault_id, vault.totp_secret_enc, step)
      .run();
    return result.meta.changes === 1;
  }
  if (!input.recoveryCode || input.totpCode) return false;
  const recovery = await consumeRecoveryCode(input.recoveryCode, vault.recovery_codes_hash_json);
  if (!recovery.matched) return false;
  const result = await env.DB.prepare(
    `UPDATE vaults SET recovery_codes_hash_json = ?
    WHERE vault_id = ? AND totp_secret_enc = ? AND recovery_codes_hash_json = ?`,
  )
    .bind(recovery.remainingJson, vault.vault_id, vault.totp_secret_enc, vault.recovery_codes_hash_json)
    .run();
  return result.meta.changes === 1;
}
