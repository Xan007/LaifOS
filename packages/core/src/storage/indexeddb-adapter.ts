import { FolderStorage } from "./folder-state.ts";
import { encryptedRecordSchema, offlineSealedRecordSchema, vaultMetaSchema } from "../schemas/vault.ts";
import { outboxSchema } from "../sync/protocol.ts";
import { CloudSession } from "./cloud-session.ts";
import { requestToPromise, txDone } from "./idb-helpers.ts";
import type {
  EncryptedRecord,
  EntityType,
  OfflineSealedRecord,
  VaultMeta,
} from "../schemas/vault.ts";
import type { SyncOutboxItem, SyncState } from "../sync/types.ts";
import type { StoredBlob, VaultStorageAdapter } from "./storage-adapter.ts";

export const DEFAULT_DB_NAME = "laifos-vault";
export const DB_VERSION = 4;
export const STORE_BLOBS = "encrypted_blobs";
export const STORE_VAULT_META = "vault_meta";
export const STORE_ENCRYPTED_RECORDS = "encrypted_records";
export const STORE_OFFLINE_QUEUE = "offline_queue";
export const STORE_SYNC_STATE = "sync_state";
export const STORE_SYNC_OUTBOX = "sync_outbox";

const META_KEY = "primary";
const SYNC_STATE_KEY = "primary";

export class IndexedDbVaultAdapter implements VaultStorageAdapter {
  readonly folder = new FolderStorage(() => this.open(), () => this.getKey());
  private getKey: () => CryptoKey | undefined = () => undefined;
  bindSessionKey(getKey: () => CryptoKey | undefined) { this.getKey = getKey; }

  private readonly dbName: string;
  private dbPromise: Promise<IDBDatabase> | null = null;

  constructor(dbName: string = DEFAULT_DB_NAME) {
    this.dbName = dbName;
  }

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;
    this.dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(this.dbName, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_BLOBS)) {
          db.createObjectStore(STORE_BLOBS, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_VAULT_META)) {
          db.createObjectStore(STORE_VAULT_META);
        }
        const records = db.objectStoreNames.contains(STORE_ENCRYPTED_RECORDS)
          ? request.transaction!.objectStore(STORE_ENCRYPTED_RECORDS)
          : db.createObjectStore(STORE_ENCRYPTED_RECORDS, { keyPath: "id" });
        for (const key of ["entityType", "updatedAt"]) {
          if (!records.indexNames.contains(key)) records.createIndex(key, key, { unique: false });
        }
        if (!db.objectStoreNames.contains(STORE_OFFLINE_QUEUE)) {
          db.createObjectStore(STORE_OFFLINE_QUEUE, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(STORE_SYNC_STATE)) {
          db.createObjectStore(STORE_SYNC_STATE);
        }
        // v3 reuses the existing stores and drops only the obsolete boolean marker.
        const upgrade = request.transaction;
        if (upgrade) {
          const sessions = upgrade.objectStore(STORE_SYNC_STATE);
          const marker = sessions.get("linked");
          marker.onsuccess = () => {
            if (marker.result) upgrade.objectStore(STORE_VAULT_META).put(new Map(), "paused");
            sessions.delete("linked");
          };
        }
        if (!db.objectStoreNames.contains(STORE_SYNC_OUTBOX)) {
          db.createObjectStore(STORE_SYNC_OUTBOX, { keyPath: "recordId" });
        }
      };
      request.onsuccess = () => {
        request.result.onversionchange = () => { void this.close(); };
        resolve(request.result);
      };
      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error ?? new Error("Failed to open IndexedDB."));
      };
    });
    return this.dbPromise;
  }

  async close(): Promise<void> {
    if (!this.dbPromise) return;
    const db = await this.dbPromise;
    db.close();
    this.dbPromise = null;
  }

  async getMeta(): Promise<VaultMeta | null> {
    const db = await this.open();
    const tx = db.transaction(STORE_VAULT_META, "readonly");
    const result = await requestToPromise(tx.objectStore(STORE_VAULT_META).get(META_KEY));
    await txDone(tx);
    return vaultMetaSchema.optional().parse(result) ?? null;
  }

  async putMeta(meta: VaultMeta): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORE_VAULT_META, "readwrite");
    tx.objectStore(STORE_VAULT_META).put(meta, META_KEY);
    await txDone(tx);
  }

  async getRecord(id: string): Promise<EncryptedRecord | null> {
    const db = await this.open();
    const tx = db.transaction(STORE_ENCRYPTED_RECORDS, "readonly");
    const result = await requestToPromise(tx.objectStore(STORE_ENCRYPTED_RECORDS).get(id));
    await txDone(tx);
    return encryptedRecordSchema.optional().parse(result) ?? null;
  }

  async listRecords(entityType?: EntityType): Promise<EncryptedRecord[]> {
    const db = await this.open();
    const tx = db.transaction(STORE_ENCRYPTED_RECORDS, "readonly");
    const store = tx.objectStore(STORE_ENCRYPTED_RECORDS);
    const request = entityType
      ? store.index("entityType").getAll(IDBKeyRange.only(entityType))
      : store.getAll();
    const result = await requestToPromise(request);
    await txDone(tx);
    return encryptedRecordSchema.array().parse(result);
  }

  async putRecord(record: EncryptedRecord): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORE_ENCRYPTED_RECORDS, "readwrite");
    tx.objectStore(STORE_ENCRYPTED_RECORDS).put(record);
    await txDone(tx);
  }

  async putRecords(records: readonly EncryptedRecord[]): Promise<void> {
    if (records.length === 0) return;
    const db = await this.open();
    const tx = db.transaction(STORE_ENCRYPTED_RECORDS, "readwrite");
    const store = tx.objectStore(STORE_ENCRYPTED_RECORDS);
    for (const record of records) {
      store.put(record);
    }
    await txDone(tx);
  }

  async deleteRecord(id: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORE_ENCRYPTED_RECORDS, "readwrite");
    tx.objectStore(STORE_ENCRYPTED_RECORDS).delete(id);
    await txDone(tx);
  }

  async enqueueOffline(record: OfflineSealedRecord): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORE_OFFLINE_QUEUE, "readwrite");
    tx.objectStore(STORE_OFFLINE_QUEUE).put(record);
    await txDone(tx);
  }

  async listOfflineQueue(): Promise<OfflineSealedRecord[]> {
    const db = await this.open();
    const tx = db.transaction(STORE_OFFLINE_QUEUE, "readonly");
    const result = await requestToPromise(tx.objectStore(STORE_OFFLINE_QUEUE).getAll());
    await txDone(tx);
    return offlineSealedRecordSchema.array().parse(result);
  }

  async removeOfflineRecord(id: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORE_OFFLINE_QUEUE, "readwrite");
    tx.objectStore(STORE_OFFLINE_QUEUE).delete(id);
    await txDone(tx);
  }

  async clearOfflineQueue(): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORE_OFFLINE_QUEUE, "readwrite");
    tx.objectStore(STORE_OFFLINE_QUEUE).clear();
    await txDone(tx);
  }

  private readonly cloud = new CloudSession(() => this.open(), () => this.getKey());

  async hasFolderSession() {
    const db = await this.open();
    return Boolean(await requestToPromise(db.transaction(STORE_SYNC_STATE).objectStore(STORE_SYNC_STATE).count("folder")));
  }

  getSyncState() { return this.cloud.getSyncState(); }
  putSyncState(state: SyncState, initialUploadAt?: string) { return this.cloud.putSyncState(state, initialUploadAt); }
  clearSyncState() { return this.cloud.clearSyncState(); }

  async enqueueSyncOutbox(item: SyncOutboxItem): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORE_SYNC_OUTBOX, "readwrite");
    const store = tx.objectStore(STORE_SYNC_OUTBOX);
    const existing = outboxSchema.optional().parse(await requestToPromise(store.get(item.recordId)));
    // Preserve the earliest baseVersion so optimistic concurrency stays accurate across multiple local edits.
    store.put(existing ? { ...item, baseVersion: existing.baseVersion } : item);
    await txDone(tx);
  }

  private readonly outboxListeners = new Set<() => void>();

  onOutboxChange(listener: () => void) {
    this.outboxListeners.add(listener);
    return () => { this.outboxListeners.delete(listener); };
  }

  async countSyncOutbox(): Promise<number> {
    const db = await this.open();
    return requestToPromise(db.transaction(STORE_SYNC_OUTBOX).objectStore(STORE_SYNC_OUTBOX).count());
  }

  async listSyncOutbox(): Promise<SyncOutboxItem[]> {
    const db = await this.open();
    const tx = db.transaction(STORE_SYNC_OUTBOX, "readonly");
    const result = await requestToPromise(tx.objectStore(STORE_SYNC_OUTBOX).getAll());
    await txDone(tx);
    return outboxSchema.array().parse(result);
  }

  async removeSyncOutbox(recordId: string): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORE_SYNC_OUTBOX, "readwrite");
    tx.objectStore(STORE_SYNC_OUTBOX).delete(recordId);
    await txDone(tx);
  }

  async clearSyncOutbox(): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(STORE_SYNC_OUTBOX, "readwrite");
    tx.objectStore(STORE_SYNC_OUTBOX).clear();
    await txDone(tx);
  }

  async getBlob(id: string): Promise<StoredBlob | undefined> {
    const db = await this.open();
    return requestToPromise(db.transaction(STORE_BLOBS).objectStore(STORE_BLOBS).get(id));
  }

  async listBlobIds(): Promise<string[]> {
    const db = await this.open();
    return (await requestToPromise(db.transaction(STORE_BLOBS).objectStore(STORE_BLOBS).getAllKeys())).map(String);
  }

  async putBlob(blob: StoredBlob): Promise<void> {
    const tx = (await this.open()).transaction(STORE_BLOBS, "readwrite");
    tx.objectStore(STORE_BLOBS).put(blob);
    await txDone(tx);
  }

  async commitRecord(record: EncryptedRecord, expected: EncryptedRecord | null, pending: SyncOutboxItem | null, preserveBase = false) {
    const db = await this.open();
    const tx = db.transaction([STORE_ENCRYPTED_RECORDS, STORE_SYNC_OUTBOX, STORE_SYNC_STATE], "readwrite");
    const records = tx.objectStore(STORE_ENCRYPTED_RECORDS);
    const queue = tx.objectStore(STORE_SYNC_OUTBOX);
    const current = encryptedRecordSchema.optional().parse(await requestToPromise(records.get(record.id)));
    if (current?.version !== expected?.version || current?.envelope.ct !== expected?.envelope.ct)
      throw new Error("Hay otra edición en curso. Vuelve a sincronizar.");
    const old = outboxSchema.optional().parse(await requestToPromise(queue.get(record.id)));
    const linked = await requestToPromise(tx.objectStore(STORE_SYNC_STATE).count());
    records.put(record);
    if (!pending) queue.delete(record.id);
    else if (linked) queue.put(preserveBase && old ? {...pending,baseVersion:old.baseVersion} : pending);
    await txDone(tx);
    if (pending && preserveBase && linked) for (const notify of this.outboxListeners) notify();
  }

  async replaceVault(meta: VaultMeta, records: readonly EncryptedRecord[], previous?: readonly EncryptedRecord[], requireEmpty = false, blobs: StoredBlob[] = []) {
    vaultMetaSchema.parse(meta);
    encryptedRecordSchema.array().parse(records);
    if (new Set(records.map(r=>r.id)).size !== records.length) throw new Error("Registros duplicados.");
    const db = await this.open();
    const tx = db.transaction(Array.from(db.objectStoreNames), "readwrite");
    const store = tx.objectStore(STORE_ENCRYPTED_RECORDS);
    if (requireEmpty && await requestToPromise(tx.objectStore(STORE_VAULT_META).count(META_KEY)))
      throw new Error("Ya existe una bóveda en este dispositivo.");
    if (previous) {
      const snapshot = new Map(previous.map(r=>[r.id,r.envelope.ct]));
      const current = encryptedRecordSchema.array().parse(await requestToPromise(store.getAll()));
      if (current.length !== previous.length || current.some(r=>snapshot.get(r.id)!==r.envelope.ct) ||
        (await requestToPromise(tx.objectStore(STORE_SYNC_STATE).count("folder"))) ||
        await requestToPromise(tx.objectStore(STORE_SYNC_STATE).count(SYNC_STATE_KEY))) throw new Error("La bóveda cambió.");
    } else {
      tx.objectStore(STORE_OFFLINE_QUEUE).clear();
      tx.objectStore(STORE_SYNC_STATE).clear();
    }
    tx.objectStore(STORE_SYNC_OUTBOX).clear();
    tx.objectStore(STORE_SYNC_STATE).delete("linked");
    tx.objectStore(STORE_VAULT_META).delete("paused");
    tx.objectStore(STORE_VAULT_META).put(meta,META_KEY);
    const assets = tx.objectStore(STORE_BLOBS);
    assets.clear();
    for (const blob of blobs) assets.put(blob);
    store.clear();
    for (const record of records) store.add(record);
    await txDone(tx);
  }

  async clearAll(): Promise<void> {
    const db = await this.open();
    const tx = db.transaction(
      [
        STORE_BLOBS,
        STORE_VAULT_META,
        STORE_ENCRYPTED_RECORDS,
        STORE_OFFLINE_QUEUE,
        STORE_SYNC_STATE,
        STORE_SYNC_OUTBOX,
      ],
      "readwrite",
    );
    tx.objectStore(STORE_BLOBS).clear();
    tx.objectStore(STORE_VAULT_META).clear();
    tx.objectStore(STORE_ENCRYPTED_RECORDS).clear();
    tx.objectStore(STORE_OFFLINE_QUEUE).clear();
    tx.objectStore(STORE_SYNC_STATE).clear();
    tx.objectStore(STORE_SYNC_OUTBOX).clear();
    await txDone(tx);
  }
}
