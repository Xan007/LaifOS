import {
  bytesEqual,
  createSalt,
  CryptoError,
  decryptPayload,
  deriveMasterKey,
  deriveSubkeys,
  encryptPayload,
  fromBase64Url,
  sha256,
  toBase64Url,
  wipeBytes,
  type Argon2idParams,
  type Bytes,
} from "@laifos/crypto";
import { vaultMetaSchema, vaultSecretsSchema, type VaultMeta, type EncryptedRecord } from "../schemas/vault.ts";
import { buildRecordAad } from "../storage/encrypted-repo.ts";
import type { VaultStorageAdapter } from "../storage/storage-adapter.ts";
import type { ActiveSession } from "./session-types.ts";
import { validateRecord } from "./staging.ts";

export class SyncConnectedError extends Error {
  constructor() {
    super("La sincronización sigue activa. La contraseña no cambió en ningún dispositivo.");
  }
}

export async function rekey(
  storage: VaultStorageAdapter,
  currentPassword: string,
  newPassword: string,
  options: { kdfParams?: Argon2idParams },
  signal: AbortSignal,
): Promise<Omit<ActiveSession, "repo">> {
  if (await storage.getSyncState() || await storage.hasFolderSession()) throw new SyncConnectedError();
  const rawMeta = await storage.getMeta();
  if (!rawMeta) {
    throw new CryptoError("INVALID_INPUT", "No vault exists on this device.");
  }
  const meta = vaultMetaSchema.parse(rawMeta);
  const oldSalt = fromBase64Url(meta.salt);
  const oldMasterKey = await deriveMasterKey(currentPassword, oldSalt, meta.kdfParams);
  let oldAuthVerifier: Bytes | undefined;
  let newMasterKey: Bytes | undefined;
  let newAuthVerifier: Bytes | undefined;
  let swapped = false;

  try {
    const oldSubkeys = await deriveSubkeys(oldMasterKey);
    oldAuthVerifier = oldSubkeys.authVerifier;
    const candidateHash = await sha256(oldAuthVerifier);
    if (!bytesEqual(candidateHash, fromBase64Url(meta.authVerifierHash))) {
      throw new CryptoError("INVALID_PASSWORD", "Current password is incorrect.");
    }

    const allRaw = await storage.listRecords();
    const newKdfParams = options.kdfParams ?? meta.kdfParams;
    const newSalt = createSalt();
    newMasterKey = await deriveMasterKey(newPassword, newSalt, newKdfParams);
    const newSubkeys = await deriveSubkeys(newMasterKey);
    newAuthVerifier = newSubkeys.authVerifier;
    const updatedAt = new Date().toISOString();

    const reencrypted: EncryptedRecord[] = [];
    for (const record of allRaw) {
      const aad = buildRecordAad(record.entityType, record.id);
      const plain = await decryptPayload(oldSubkeys.dataKey, record.envelope, aad);
      try {
        const envelope = await encryptPayload(newSubkeys.dataKey, plain, aad);
        reencrypted.push({ ...record, version: record.version + 1, updatedAt, envelope });
      } finally {
        wipeBytes(plain);
      }
    }
    const nextMeta: VaultMeta = {
      ...meta,
      salt: toBase64Url(newSalt),
      kdfParams: newKdfParams,
      authVerifierHash: toBase64Url(await sha256(newAuthVerifier)),
      updatedAt,
    };

    const secretsRecord = reencrypted.find((r) => r.id === "secrets" && r.entityType === "vault_secrets");
    if (!secretsRecord) throw new CryptoError("CORRUPTED_ENVELOPE", "Missing vault secrets.");
    const secrets = vaultSecretsSchema.parse(await validateRecord(newSubkeys.dataKey, secretsRecord));
    signal.throwIfAborted();
    const blobs = [];
    for (const id of await storage.listBlobIds()) {
      const blob = await storage.getBlob(id);
      if (!blob) throw new Error("Missing encrypted blob");
      const aad = "laifos-v1|blob|" + id;
      const bytes = await decryptPayload(oldSubkeys.dataKey, blob.envelope, aad);
      try {
        blobs.push({ id, envelope: await encryptPayload(newSubkeys.dataKey, bytes, aad) });
      } finally { wipeBytes(bytes); }
    }
    signal.throwIfAborted();
    await storage.replaceVault(nextMeta, reencrypted, allRaw, false, blobs);
    signal.throwIfAborted();
    swapped = true;
    return {
      meta: nextMeta,
      secrets,
      salt: newSalt,
      masterKey: newMasterKey,
      dataKey: newSubkeys.dataKey,
      backupKey: newSubkeys.backupKey,
      authVerifier: newAuthVerifier,
    };
  } finally {
    wipeBytes(oldMasterKey);
    wipeBytes(oldAuthVerifier);
    if (!swapped) {
      wipeBytes(newMasterKey);
      wipeBytes(newAuthVerifier);
    }
  }
}
