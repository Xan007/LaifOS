import {
  bytesEqual,
  CryptoError,
  deriveSubkeys,
  fromBase64Url,
  sha256,
  wipeBytes,
  type Bytes,
} from "@laifos/crypto";
import { vaultMetaSchema, vaultSecretsSchema, type VaultMeta } from "../schemas/vault.ts";
import { EncryptedRepo } from "../storage/encrypted-repo.ts";
import type { VaultStorageAdapter } from "../storage/storage-adapter.ts";
import type { ActiveSession, UnlockVaultResult } from "./session-types.ts";
import { drainOfflineQueue } from "./sealed-import.ts";

export async function unlockWithDerivedMasterKey(params: {
  storage: VaultStorageAdapter;
  now: () => Date;
  masterKey: Bytes;
  meta: VaultMeta;
  invalidPasswordMessage: string;
  onUnlocked: (session: Omit<ActiveSession, "repo">) => void;
}): Promise<UnlockVaultResult> {
  const { storage, now, masterKey, meta, invalidPasswordMessage, onUnlocked } = params;
  const salt = fromBase64Url(meta.salt);
  let authVerifier: Bytes | undefined;
  let completed = false;
  try {
    const subkeys = await deriveSubkeys(masterKey);
    authVerifier = subkeys.authVerifier;
    const candidateHash = await sha256(authVerifier);
    const expectedHash = fromBase64Url(meta.authVerifierHash);
    if (!bytesEqual(candidateHash, expectedHash)) {
      throw new CryptoError("INVALID_PASSWORD", invalidPasswordMessage);
    }
    const repo = new EncryptedRepo(storage, () => subkeys.dataKey, now);
    const secrets = await repo.get("vault_secrets", vaultSecretsSchema, "secrets");
    if (!secrets) {
      throw new CryptoError("CORRUPTED_ENVELOPE", "Vault secrets record is missing.");
    }
    const { offlineNotes, sealedSummary } = await drainOfflineQueue(storage, secrets, repo);
    onUnlocked({
      meta,
      secrets,
      salt,
      masterKey,
      dataKey: subkeys.dataKey,
      backupKey: subkeys.backupKey,
      authVerifier,
    });
    completed = true;
    return { meta, secrets, offlineNotes, sealedSummary };
  } finally {
    if (!completed) {
      wipeBytes(masterKey);
      wipeBytes(authVerifier);
    }
  }
}

export async function requireStoredMeta(storage: VaultStorageAdapter): Promise<VaultMeta> {
  const rawMeta = await storage.getMeta();
  if (!rawMeta) {
    throw new CryptoError("INVALID_INPUT", "No vault exists on this device.");
  }
  return vaultMetaSchema.parse(rawMeta);
}
