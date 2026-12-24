export const DEFAULT_DB_NAME = "laifos-vault";
export const DB_VERSION = 4;
export const STORE_BLOBS = "encrypted_blobs";
export const STORE_VAULT_META = "vault_meta";
export const STORE_ENCRYPTED_RECORDS = "encrypted_records";
export const STORE_OFFLINE_QUEUE = "offline_queue";
export const STORE_SYNC_STATE = "sync_state";
export const STORE_SYNC_OUTBOX = "sync_outbox";

export function openVaultDatabase(dbName: string, onVersionChange: () => void): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, DB_VERSION);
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
      request.result.onversionchange = onVersionChange;
      resolve(request.result);
    };
    request.onerror = () => {
      reject(request.error ?? new Error("Failed to open IndexedDB."));
    };
  });
}
