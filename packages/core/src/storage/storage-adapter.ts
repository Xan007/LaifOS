import type {
  EncryptedRecord,
  EntityType,
  OfflineSealedRecord,
  VaultMeta,
} from "../schemas/vault.ts";
import type { SyncOutboxItem, SyncState } from "../sync/types.ts";

/**
 * Storage contract decoupled from IndexedDB so tests and future platforms
 * (e.g., Tauri/SQLite) can plug in alternative backends cleanly.
 */
export type StoredBlob = { id: string; envelope: EncryptedRecord["envelope"] };

export interface VaultStorageAdapter {
  bindSessionKey(getKey: () => CryptoKey | undefined): void;
  replaceVault(meta: VaultMeta, records: readonly EncryptedRecord[], previous?: readonly EncryptedRecord[], requireEmpty?: boolean, blobs?: StoredBlob[]): Promise<void>;
  commitRecord(record: EncryptedRecord, expected: EncryptedRecord | null, pending: SyncOutboxItem | null, preserveBase?: boolean): Promise<void>;
  getBlob(id: string): Promise<StoredBlob | undefined>;
  putBlob(blob: StoredBlob): Promise<void>;
  listBlobIds(): Promise<string[]>;
  getMeta(): Promise<VaultMeta | null>;
  putMeta(meta: VaultMeta): Promise<void>;

  getRecord(id: string): Promise<EncryptedRecord | null>;
  listRecords(entityType?: EntityType): Promise<EncryptedRecord[]>;
  putRecord(record: EncryptedRecord): Promise<void>;
  putRecords(records: readonly EncryptedRecord[]): Promise<void>;
  deleteRecord(id: string): Promise<void>;

  enqueueOffline(record: OfflineSealedRecord): Promise<void>;
  listOfflineQueue(): Promise<OfflineSealedRecord[]>;
  removeOfflineRecord(id: string): Promise<void>;
  clearOfflineQueue(): Promise<void>;

  hasFolderSession(): Promise<boolean>;
  getSyncState(): Promise<SyncState | null>;
  putSyncState(state: SyncState, initialUploadAt?: string): Promise<void>;
  clearSyncState(): Promise<void>;

  enqueueSyncOutbox(item: SyncOutboxItem): Promise<void>;
  listSyncOutbox(): Promise<SyncOutboxItem[]>;
  removeSyncOutbox(recordId: string): Promise<void>;
  clearSyncOutbox(): Promise<void>;

  clearAll(): Promise<void>;
  onStorageMutation?(listener: () => void): () => void;
}
