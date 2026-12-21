import { decryptPayload, encryptPayload, utf8Decode, utf8Encode } from "@laifos/crypto";
import type { ZodType, ZodTypeDef } from "zod";
import {
  encryptedRecordSchema,
  type EncryptedRecord,
  type EntityType,
} from "../schemas/vault.ts";
import { habitLogSchema } from "../schemas/habits.ts";
import { planSchema } from "../schemas/plans.ts";
import type { VaultStorageAdapter } from "./storage-adapter.ts";

export const RECORD_AAD_PREFIX = "laifos-v1|record";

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
 * and validates with Zod after decryption.
 */
export class EncryptedRepo {
  private readonly storage: VaultStorageAdapter;
  private getKey: () => CryptoKey;
  private readonly lifetime = new AbortController();

  private readonly habitListeners = new Set<(mark: 'positive' | 'negative') => void>();

  onHabitMark(listener: (mark: 'positive' | 'negative') => void) {
    this.habitListeners.add(listener);
    return () => { this.habitListeners.delete(listener); };
  }

  private readonly planListeners = new Set<(complete: boolean) => void>();

  onPlanProgress(listener: (complete: boolean) => void) {
    this.planListeners.add(listener);
    return () => { this.planListeners.delete(listener); };
  }

  private readonly buffers = new Set<WeakRef<Uint8Array>>();

  get signal() { return this.lifetime.signal; }

  close() {
    this.getKey = () => { throw new Error("Vault locked"); };
    this.lifetime.abort();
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
  private readonly now: () => Date;

  constructor(
    storage: VaultStorageAdapter,
    getKey: () => CryptoKey,
    now: () => Date = () => new Date(),
  ) {
    this.storage = storage;
    this.getKey = getKey;
    this.now = now;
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
    if (options.expectedIv !== undefined && (existing?.envelope.iv ?? null) !== options.expectedIv) throw new Error("El registro ha cambiado.");
    const baseVersion = existing ? existing.version : 0;
    const version = baseVersion + 1;
    const updatedAt = options.updatedAt ?? this.now().toISOString();
    const deletedAt = options.deletedAt ?? null;

    const key = this.getKey();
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
    await this.storage.commitRecord(record, existing, options.skipOutbox ? null : {
      recordId: validated.id, entityType, baseVersion, queuedAt: updatedAt,
    }, true);
    if (entityType === 'habit_log' && !deletedAt && !options.skipOutbox && this.habitListeners.size) {
      await this.notifyHabitMark(existing, validated);
    }
    if (entityType === 'plan' && existing && !deletedAt && this.planListeners.size) {
      void this.notifyProgress(existing, validated);
    }
    return record;
  }

  private async notifyHabitMark(previous: EncryptedRecord | null | undefined, value: unknown) {
    try {
      const log = habitLogSchema.parse(value);
      let positive = 0, negative = 0;
      if (previous) {
        const aad = buildRecordAad('habit_log', previous.id);
        const bytes = await decryptPayload(this.getKey(), previous.envelope, aad);
        try {
          const old = habitLogSchema.parse(JSON.parse(utf8Decode(bytes)));
          positive = old.positiveCount;
          negative = old.negativeCount;
        } finally { bytes.fill(0); }
      }
      // Only a new mark is an action. Never forward text, dates or identifiers.
      if (log.positiveCount > positive) {
        for (const notify of this.habitListeners) notify('positive');
      } else if (log.negativeCount > negative) {
        for (const notify of this.habitListeners) notify('negative');
      }
    } catch {
      // Optional reactions must never fail a committed write.
    }
  }

  private async notifyProgress(previous: EncryptedRecord, value: unknown) {
    try {
      const bytes = await decryptPayload(this.getKey(), previous.envelope, buildRecordAad("plan", previous.id));
      try {
        const old = planSchema.parse(JSON.parse(utf8Decode(bytes))).stages.flatMap(stage => stage.steps);
        const steps = planSchema.parse(value).stages.flatMap(stage => stage.steps);
        const pending = new Set(old.filter(step => !step.done).map(step => step.id));
        if (steps.some(step => step.done && pending.has(step.id))) {
          for (const notify of this.planListeners) notify(steps.every(step => step.done));
        }
      } finally { bytes.fill(0); }
    } catch {
      // Optional feedback must never interrupt a committed write.
    }
  }

  async get<T>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    id: string,
    options: ListOptions = {},
  ): Promise<T | null> {
    const raw = await this.storage.getRecord(id);
    if (!raw) return null;
    const record = encryptedRecordSchema.parse(raw);
    if (record.entityType !== entityType) return null;
    if (!options.includeDeleted && record.deletedAt !== null) return null;

    const plaintext = await decryptPayload(
      this.getKey(),
      record.envelope,
      buildRecordAad(record.entityType, record.id),
    );
    const parsed = JSON.parse(utf8Decode(plaintext)) as unknown;
    return schema.parse(parsed);
  }

  async list<T>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    options: ListOptions = {},
  ): Promise<T[]> {
    const rawRecords = await this.storage.listRecords(entityType);
    const out: T[] = [];
    for (const raw of rawRecords) {
      const record = encryptedRecordSchema.parse(raw);
      if (!options.includeDeleted && record.deletedAt !== null) continue;
      const plaintext = await decryptPayload(
        this.getKey(),
        record.envelope,
        buildRecordAad(record.entityType, record.id),
      );
      const parsed = JSON.parse(utf8Decode(plaintext)) as unknown;
      out.push(schema.parse(parsed));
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
    await this.put(
      entityType,
      schema,
      { ...current, deletedAt },
      { deletedAt, updatedAt: deletedAt },
    );
  }

  async purge(id: string): Promise<void> {
    await this.storage.deleteRecord(id);
  }

  async listRaw(entityType?: EntityType): Promise<EncryptedRecord[]> {
    return this.storage.listRecords(entityType);
  }
}
