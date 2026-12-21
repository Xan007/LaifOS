import { protectSession, readSession } from "./session-state.ts";
import { requestToPromise, txDone } from "./idb-helpers.ts";
import type { EncryptedRecord } from "../schemas/vault.ts";
import type { SyncOutboxItem, SyncState } from "../sync/types.ts";

const STORE_SYNC_STATE = "sync_state";
const STORE_SYNC_OUTBOX = "sync_outbox";
const STORE_VAULT_META = "vault_meta";
const STORE_ENCRYPTED_RECORDS = "encrypted_records";
const SYNC_STATE_KEY = "primary";

export class CloudSession {
  constructor(private open: () => Promise<IDBDatabase>, private getKey: () => CryptoKey | undefined) {}

  async getSyncState(): Promise<SyncState | null> {
    const db = await this.open();
    const tx = db.transaction(STORE_SYNC_STATE, "readonly");
    const result = await requestToPromise(tx.objectStore(STORE_SYNC_STATE).get(SYNC_STATE_KEY));
    await txDone(tx);
    if (result === undefined) return null;
    const key = this.getKey();
    const state = await readSession(result,key);
    if (key && this.getKey() !== key) throw new Error("Bóveda bloqueada.");
    if (key && "sessionToken" in result) await this.putSyncState(state);
    return state;
  }

  async putSyncState(state: SyncState, initialUploadAt?: string): Promise<void> {
    const db = await this.open();
    const key = this.getKey();
    if (!key) throw new Error("Bóveda bloqueada.");
    const stored = await protectSession(state,key);
    if (key !== this.getKey()) throw new Error("Bóveda bloqueada.");
    const tx = db.transaction([STORE_SYNC_STATE, STORE_ENCRYPTED_RECORDS, STORE_SYNC_OUTBOX, STORE_VAULT_META], "readwrite");
    if (await requestToPromise(tx.objectStore(STORE_SYNC_STATE).count("folder")))
      throw new Error("Desconecta primero la otra nube.");
    const metadata = tx.objectStore(STORE_VAULT_META);
    const paused: Map<string, { iv: string; version: number }> | undefined =
      await requestToPromise(metadata.get("paused"));
    if (paused && !initialUploadAt) {
      const records: EncryptedRecord[] = await requestToPromise(tx.objectStore(STORE_ENCRYPTED_RECORDS).getAll());
      for (const record of records) {
        const prior = paused.get(record.id);
        if (prior?.iv === record.envelope.iv) continue;
        tx.objectStore(STORE_SYNC_OUTBOX).put({ recordId: record.id, entityType: record.entityType,
          baseVersion: prior?.version ?? 0, queuedAt: record.updatedAt });
      }
    }
    metadata.delete("paused");
    tx.objectStore(STORE_SYNC_STATE).delete("linked");
    tx.objectStore(STORE_SYNC_STATE).put(stored, SYNC_STATE_KEY);
    if (initialUploadAt) {
      const queue = tx.objectStore(STORE_SYNC_OUTBOX);
      queue.clear();
      const cursor = tx.objectStore(STORE_ENCRYPTED_RECORDS).openCursor();
      cursor.onsuccess = () => {
        const row = cursor.result;
        if (!row) return;
        const { id, entityType } = row.value as EncryptedRecord;
        queue.put({ recordId: id, entityType, baseVersion: 0, queuedAt: initialUploadAt });
        row.continue();
      };
    }
    await txDone(tx);
  }

  async clearSyncState(): Promise<void> {
    const db = await this.open();
    const tx = db.transaction([STORE_SYNC_STATE, STORE_ENCRYPTED_RECORDS, STORE_SYNC_OUTBOX, STORE_VAULT_META], "readwrite");
    const sessions = tx.objectStore(STORE_SYNC_STATE);
    if (await requestToPromise(sessions.count(SYNC_STATE_KEY))) {
      const records: EncryptedRecord[] = await requestToPromise(tx.objectStore(STORE_ENCRYPTED_RECORDS).getAll());
      const pending: SyncOutboxItem[] = await requestToPromise(tx.objectStore(STORE_SYNC_OUTBOX).getAll());
      const bases = new Map(pending.map(item => [item.recordId, item.baseVersion]));
      const paused = new Map(records.map(r => [r.id, {
        iv: bases.has(r.id) ? "" : r.envelope.iv, version: bases.get(r.id) ?? r.version,
      }]));
      tx.objectStore(STORE_VAULT_META).put(paused, "paused");
    }
    sessions.delete("linked");
    sessions.delete(SYNC_STATE_KEY);
    await txDone(tx);
  }

}
