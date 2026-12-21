import type { StoredBlob } from "./storage-adapter.ts";
import { decryptPayload, encryptPayload, utf8Decode, wipeBytes } from "@laifos/crypto";
import { folderStateSchema, type FolderState } from "../sync/cloud-folder.ts";
import { aeadEnvelopeSchema, type EncryptedRecord } from "../schemas/vault.ts";

import { requestToPromise as read, txDone as done } from "./idb-helpers.ts";

const aad = "laifos-v1|local-folder-session";

export class FolderStorage {
  constructor(private open: () => Promise<IDBDatabase>, private key: () => CryptoKey | undefined) {}

  async load(): Promise<FolderState | null> {
    const key = this.key();
    if (!key) return null;
    const db = await this.open();
    const raw: unknown = await read(db.transaction("sync_state").objectStore("sync_state").get("folder"));
    if (!raw) return null;
    const envelope = aeadEnvelopeSchema.parse(raw);
    const bytes = await decryptPayload(key, envelope, aad);
    try {
      if (this.key() !== key) throw new Error("Bóveda bloqueada.");
      return { ...folderStateSchema.parse(JSON.parse(utf8Decode(bytes))), revision: envelope.iv };
    } finally { wipeBytes(bytes); }
  }

  // Publish the cursor, merged data and acknowledgements as a single CAS.
  async save(state: FolderState, options: {
    start?: boolean;
    seed?: boolean;
    before?: EncryptedRecord[];
    assets?: StoredBlob[];
    after?: EncryptedRecord[];
  } = {}) {
    const key = this.key();
    if (!key) throw new Error("Bóveda bloqueada.");
    const encrypted = await encryptPayload(key, JSON.stringify(folderStateSchema.parse(state)), aad);
    const db = await this.open();
    const tx = db.transaction(["sync_state", "encrypted_records", "sync_outbox", "vault_meta", "encrypted_blobs"], "readwrite");
    const sessions = tx.objectStore("sync_state");
    const records = tx.objectStore("encrypted_records");
    const queue = tx.objectStore("sync_outbox");
    const [cloud, active, meta, current] = await Promise.all([
      read(sessions.count("primary")), read(sessions.get("folder")),
      read(tx.objectStore("vault_meta").get("primary")),
      options.seed || options.before ? read(records.getAll()) as Promise<EncryptedRecord[]> : [],
    ]);
    const expected = new Map(options.before?.map(r => [r.id, r.envelope.ct]));
    if (cloud || active?.iv !== state.revision || (!options.start && !active) ||
      key !== this.key() || meta?.vaultId !== state.vaultId ||
      (options.before && (expected.size !== current.length || current.some(r => expected.get(r.id) !== r.envelope.ct))))
      throw new Error("Hay otra edición en curso. Vuelve a sincronizar.");
    for (const asset of options.assets ?? []) tx.objectStore("encrypted_blobs").put(asset);
    sessions.put(encrypted, "folder");
    sessions.delete("linked");
    if (options.before || options.seed) queue.clear();
    if (options.seed) for (const record of current) {
      queue.put({ recordId: record.id, entityType: record.entityType, baseVersion: 0, queuedAt: record.updatedAt });
    }
    for (const record of options.after ?? []) {
      if (expected.get(record.id) !== record.envelope.ct) records.put(record);
    }
    await done(tx);
  }

  async disconnect() {
    const db = await this.open();
    const tx = db.transaction(["sync_state", "sync_outbox"], "readwrite");
    if (!await read(tx.objectStore("sync_state").count("folder"))) return;
    tx.objectStore("sync_state").delete("folder");
    tx.objectStore("sync_outbox").clear();
    await done(tx);
  }
}
