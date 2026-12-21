import { CryptoError, importPublicKeySpki, sealOfflineNote } from "@laifos/crypto";
import type { VaultStorageAdapter } from "../storage/storage-adapter.ts";
import type { VaultMeta } from "../schemas/vault.ts";

export async function enqueueSealed(
  storage: VaultStorageAdapter,
  meta: VaultMeta | null,
  text: string,
  createdAt: string,
) {
  if (!meta || !text.trim()) throw new CryptoError("INVALID_INPUT", "Missing vault or empty note.");
  const publicKey = await importPublicKeySpki(meta.sealedBoxPublicKey);
  const sealedBox = await sealOfflineNote(publicKey, text);
  const record = { id: crypto.randomUUID(), createdAt, sealedBox };
  await storage.enqueueOffline(record);
  return record;
}
