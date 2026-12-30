import { decryptPayload, encryptPayload, utf8Decode, utf8Encode } from "@laifos/crypto";
import type { ZodType, ZodTypeDef } from "zod";
import {
  encryptedRecordSchema,
  type EncryptedRecord,
  type EntityType,
} from "../schemas/vault.ts";
import type { VaultStorageAdapter } from "./storage-adapter.ts";
import { stableStringify } from "./stable-json.ts";
import { DecryptedVaultCache, type CachedRecord } from "../vault/decrypted-cache.ts";
import { notifyHabitMark, notifyPlanProgress } from "./repo-reactions.ts";

export const RECORD_AAD_PREFIX = "laifos-v1|record";
const NOOP_OMIT_KEYS = new Set(["updatedAt"]);
const DECRYPT_CONCURRENCY = 8;

/** Builds strict AAD binding ciphertext to its record type and ID. */
export function buildRecordAad(entityType: EntityType, id: string): string {
  return `${RECORD_AAD_PREFIX}|${entityType}|${id}`;
}

export interface ListOptions {
  /** Include soft-deleted records (`deletedAt !== null`). Defaults to `false`. */
  readonly includeDeleted?: boolean;
}

/**
 * Type-safe encrypted repository over `VaultStorageAdapter`.
 * Every write validates with Zod before encryption; every read verifies AAD
 * and validates with Zod after decryption, backed by a session-scoped
 * in-memory cache that is wiped immediately on lock.
 */
export class EncryptedRepo {
  private readonly storage: VaultStorageAdapter;
  private getKey: () => CryptoKey;
  private readonly lifetime = new AbortController();
  readonly cache = new DecryptedVaultCache();

  private readonly habitListeners = new Set<(mark: "positive" | "negative") => void>();
  private readonly planListeners = new Set<(complete: boolean) => void>();
  private readonly buffers = new Set<WeakRef<Uint8Array>>();
  private readonly now: () => Date;
  private readonly unsubMutation?: () => void;

  constructor(
    storage: VaultStorageAdapter,
    getKey: () => CryptoKey,
    now: () => Date = () => new Date(),
  ) {
    this.storage = storage;
    this.getKey = getKey;
    this.now = now;
    this.unsubMutation = storage.onStorageMutation?.(() => this.cache.invalidate());
  }

  onHabitMark(listener: (mark: "positive" | "negative") => void) {
    this.habitListeners.add(listener);
    return () => { this.habitListeners.delete(listener); };
  }

  onPlanProgress(listener: (complete: boolean) => void) {
    this.planListeners.add(listener);
    return () => { this.planListeners.delete(listener); };
  }

  get signal() { return this.lifetime.signal; }

  invalidateCache(entityType?: EntityType): void {
    this.cache.invalidate(entityType);
  }

  close() {
    this.unsubMutation?.();
    this.getKey = () => { throw new Error("Vault locked"); };
    this.lifetime.abort();
    this.cache.clear();
    this.planListeners.clear();
    this.habitListeners.clear();
    for (const ref of this.buffers) ref.deref()?.fill(0);
    this.buffers.clear();
  }

  async putBlob(id: string, bytes: Uint8Array) {
    const envelope = await encryptPayload(this.getKey(), bytes, "laifos-v1|blob|" + id);
    if (envelope.ct.length + 128 > 5 * 1024 * 1024) throw new RangeError("Blob too large");
    this.signal.throwIfAborted();
    await this.storage.putBlob({ id, envelope });
  }

  async getBlob(id: string) {
    const blob = await this.storage.getBlob(id);
    if (!blob) throw new Error("Missing encrypted blob");
    const bytes = await decryptPayload(this.getKey(), blob.envelope, "laifos-v1|blob|" + id);
    if (this.signal.aborted) bytes.fill(0);
    this.signal.throwIfAborted();
    for (const ref of this.buffers) if (!ref.deref()) this.buffers.delete(ref);
    this.buffers.add(new WeakRef(bytes));
    return bytes;
  }

  async recordIv(id: string) {
    return (await this.storage.getRecord(id))?.envelope.iv ?? null;
  }

  async put<T extends { id: string }>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    value: T,
    options: { deletedAt?: string | null; updatedAt?: string; skipOutbox?: boolean; expectedIv?: string | null } = {},
  ): Promise<EncryptedRecord> {
    const validated = schema.parse(value);
    const existing = await this.storage.getRecord(validated.id);
    if (options.expectedIv !== undefined && (existing?.envelope.iv ?? null) !== options.expectedIv) {
      throw new Error("El registro ha cambiado.");
    }
    const baseVersion = existing ? existing.version : 0;
    const version = baseVersion + 1;
    const updatedAt = options.updatedAt ?? this.now().toISOString();
    const deletedAt = options.deletedAt ?? null;

    const key = this.getKey();
    if (existing && !options.skipOutbox && existing.entityType === entityType && existing.deletedAt === deletedAt) {
      const cached = this.cache.get(entityType, validated.id);
      let prevValue: unknown;
      if (cached && cached.iv === existing.envelope.iv) {
        prevValue = cached.value;
      } else {
        const prevBytes = await decryptPayload(key, existing.envelope, buildRecordAad(entityType, validated.id));
        try {
          prevValue = JSON.parse(utf8Decode(prevBytes)) as unknown;
        } finally {
          prevBytes.fill(0);
        }
      }
      if (stableStringify(prevValue, NOOP_OMIT_KEYS) === stableStringify(validated, NOOP_OMIT_KEYS)) {
        return existing;
      }
    }

    const envelope = await encryptPayload(
      key,
      utf8Encode(JSON.stringify(validated)),
      buildRecordAad(entityType, validated.id),
    );

    const record: EncryptedRecord = {
      id: validated.id,
      entityType,
      version,
      updatedAt,
      deletedAt,
      envelope,
    };
    if (this.getKey() !== key) throw new Error("Bóveda bloqueada.");
    await this.storage.commitRecord(
      record,
      existing,
      options.skipOutbox ? null : { recordId: validated.id, entityType, baseVersion, queuedAt: updatedAt },
      true,
    );
    this.cache.set(entityType, validated.id, {
      iv: record.envelope.iv,
      deletedAt: record.deletedAt,
      value: validated,
    });
    if (entityType === "habit_log" && !deletedAt && !options.skipOutbox && this.habitListeners.size) {
      await notifyHabitMark(this.getKey, this.habitListeners, existing, validated);
    }
    if (entityType === "plan" && existing && !deletedAt && this.planListeners.size) {
      void notifyPlanProgress(this.getKey, this.planListeners, existing, validated);
    }
    return record;
  }

  async get<T>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    id: string,
    options: ListOptions = {},
  ): Promise<T | null> {
    this.getKey();
    const cached = this.cache.get(entityType, id);
    if (cached) {
      if (!options.includeDeleted && cached.deletedAt !== null) return null;
      return cached.value as T;
    }
    if (this.cache.hasCollection(entityType)) return null;

    const raw = await this.storage.getRecord(id);
    if (!raw) return null;
    const record = encryptedRecordSchema.parse(raw);
    if (record.entityType !== entityType) return null;

    const plaintext = await decryptPayload(
      this.getKey(),
      record.envelope,
      buildRecordAad(record.entityType, record.id),
    );
    let parsed: T;
    try {
      parsed = schema.parse(JSON.parse(utf8Decode(plaintext)) as unknown);
    } finally {
      plaintext.fill(0);
    }
    if (!this.signal.aborted) {
      this.cache.set(entityType, record.id, {
        iv: record.envelope.iv,
        deletedAt: record.deletedAt,
        value: parsed,
      });
    }
    if (!options.includeDeleted && record.deletedAt !== null) return null;
    return parsed;
  }

  async list<T>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    options: ListOptions = {},
  ): Promise<T[]> {
    const key = this.getKey();
    if (this.cache.hasCollection(entityType)) {
      return this.cache.list(entityType, Boolean(options.includeDeleted)) as T[];
    }

    const rawRecords = await this.storage.listRecords(entityType);
    const entries: Array<readonly [string, CachedRecord]> = [];
    for (let i = 0; i < rawRecords.length; i += DECRYPT_CONCURRENCY) {
      this.signal.throwIfAborted();
      const chunk = rawRecords.slice(i, i + DECRYPT_CONCURRENCY);
      const decoded = await Promise.all(
        chunk.map(async (raw): Promise<readonly [string, CachedRecord]> => {
          const record = encryptedRecordSchema.parse(raw);
          const plaintext = await decryptPayload(
            key,
            record.envelope,
            buildRecordAad(record.entityType, record.id),
          );
          try {
            const parsed = schema.parse(JSON.parse(utf8Decode(plaintext)) as unknown);
            return [record.id, { iv: record.envelope.iv, deletedAt: record.deletedAt, value: parsed }];
          } finally {
            plaintext.fill(0);
          }
        }),
      );
      entries.push(...decoded);
      if (rawRecords.length > DECRYPT_CONCURRENCY && i + DECRYPT_CONCURRENCY < rawRecords.length) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }
    if (!this.signal.aborted) {
      this.cache.setCollection(entityType, entries);
    }
    const out: T[] = [];
    for (const [, entry] of entries) {
      if (!options.includeDeleted && entry.deletedAt !== null) continue;
      out.push(entry.value as T);
    }
    return out;
  }

  async softDelete<T extends { id: string; deletedAt?: string | null }>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    id: string,
  ): Promise<void> {
    const current = await this.get(entityType, schema, id, { includeDeleted: true });
    if (!current) return;
    const deletedAt = this.now().toISOString();
    await this.put(entityType, schema, { ...current, deletedAt }, { deletedAt, updatedAt: deletedAt });
  }

  async purge(id: string): Promise<void> {
    await this.storage.deleteRecord(id);
    this.cache.deleteById(id);
  }

  async listRaw(entityType?: EntityType): Promise<EncryptedRecord[]> {
    return this.storage.listRecords(entityType);
  }
}
