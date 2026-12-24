import type { EntityType } from "../schemas/vault.ts";

export interface CachedRecord {
  readonly iv: string;
  readonly deletedAt: string | null;
  readonly value: unknown;
}

/**
 * In-memory cache of decrypted vault records scoped to a single unlocked session.
 * Cleared immediately when the vault locks (`EncryptedRepo.close()`).
 */
export class DecryptedVaultCache {
  private readonly collections = new Map<EntityType, Map<string, CachedRecord>>();
  private readonly loaded = new Set<EntityType>();
  private readonly versions = new Map<EntityType, number>();
  private readonly listeners = new Map<EntityType, Set<() => void>>();

  get size(): number {
    let total = 0;
    for (const col of this.collections.values()) total += col.size;
    return total;
  }

  hasCollection(entityType: EntityType): boolean {
    return this.loaded.has(entityType);
  }

  get(entityType: EntityType, id: string): CachedRecord | undefined {
    return this.collections.get(entityType)?.get(id);
  }

  list(entityType: EntityType, includeDeleted = false): unknown[] {
    const col = this.collections.get(entityType);
    if (!col) return [];
    const out: unknown[] = [];
    for (const entry of col.values()) {
      if (!includeDeleted && entry.deletedAt !== null) continue;
      out.push(entry.value);
    }
    return out;
  }

  set(entityType: EntityType, id: string, entry: CachedRecord): void {
    let col = this.collections.get(entityType);
    if (!col) {
      col = new Map();
      this.collections.set(entityType, col);
    }
    col.set(id, entry);
    this.bump(entityType);
  }

  setCollection(entityType: EntityType, entries: Iterable<readonly [string, CachedRecord]>): void {
    const col = new Map<string, CachedRecord>();
    for (const [id, entry] of entries) {
      col.set(id, entry);
    }
    this.collections.set(entityType, col);
    this.loaded.add(entityType);
    this.bump(entityType);
  }

  deleteById(id: string): void {
    for (const [entityType, col] of this.collections.entries()) {
      if (col.delete(id)) {
        this.bump(entityType);
      }
    }
  }

  invalidate(entityType?: EntityType): void {
    if (entityType) {
      this.collections.delete(entityType);
      this.loaded.delete(entityType);
      this.bump(entityType);
      return;
    }
    const touched = new Set<EntityType>([
      ...this.collections.keys(),
      ...this.loaded.keys(),
      ...this.listeners.keys(),
    ]);
    this.collections.clear();
    this.loaded.clear();
    for (const type of touched) this.bump(type);
  }

  clear(): void {
    this.collections.clear();
    this.loaded.clear();
    this.versions.clear();
    this.listeners.clear();
  }

  getVersion(entityType: EntityType): number {
    return this.versions.get(entityType) ?? 0;
  }

  subscribe(entityType: EntityType, listener: () => void): () => void {
    let set = this.listeners.get(entityType);
    if (!set) {
      set = new Set();
      this.listeners.set(entityType, set);
    }
    set.add(listener);
    return () => {
      set.delete(listener);
      if (set.size === 0) this.listeners.delete(entityType);
    };
  }

  private bump(entityType: EntityType): void {
    this.versions.set(entityType, (this.versions.get(entityType) ?? 0) + 1);
    const set = this.listeners.get(entityType);
    if (!set) return;
    for (const notify of set) notify();
  }
}
