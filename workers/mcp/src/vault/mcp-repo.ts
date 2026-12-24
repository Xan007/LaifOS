import { decryptPayload, encryptPayload, utf8Decode, utf8Encode, type AeadEnvelope } from "@laifos/crypto";
import { buildRecordAad, type EntityType } from "@laifos/core";
import type { ZodType, ZodTypeDef } from "zod";
import type { SyncRecordRow } from "../types.ts";

/** Hard-blocked entity types that MCP can NEVER read or write. */
const BLOCKED_ENTITY_TYPES: ReadonlySet<string> = new Set(["vault_secrets"]);

export interface StoredItem<T> {
  readonly data: T;
  readonly version: number;
  readonly updatedAt: string;
  readonly deletedAt: string | null;
}

export interface McpVaultRepo {
  list<T>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    options?: { includeDeleted?: boolean },
  ): Promise<StoredItem<T>[]>;
  get<T>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    recordId: string,
    options?: { includeDeleted?: boolean },
  ): Promise<StoredItem<T> | null>;
  put<T extends { id: string }>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    value: T,
    options?: { baseVersion?: number; deletedAt?: string | null; updatedAt?: string },
  ): Promise<{ id: string; version: number; updatedAt: string }>;
}

/**
 * Direct E2EE repository over Cloudflare D1 `sync_records` using the
 * request-scoped unwrapped `dataKey`. Keeps byte-for-byte compatibility with
 * LaifOS PWA sync (`buildRecordAad`, `AES-256-GCM`, optimistic `version` & `server_seq`).
 */
export class VaultMcpRepo implements McpVaultRepo {
  private readonly db: D1Database;
  private readonly vaultId: string;
  private readonly dataKey: CryptoKey;

  constructor(db: D1Database, vaultId: string, dataKey: CryptoKey) {
    this.db = db;
    this.vaultId = vaultId;
    this.dataKey = dataKey;
  }

  private assertAllowed(entityType: EntityType): void {
    if (BLOCKED_ENTITY_TYPES.has(entityType)) {
      throw new Error(`Entity type "${entityType}" is blocked from MCP access.`);
    }
  }

  async list<T>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    options: { includeDeleted?: boolean } = {},
  ): Promise<StoredItem<T>[]> {
    this.assertAllowed(entityType);
    const sql = options.includeDeleted
      ? "SELECT vault_id, record_id, entity_type, version, server_seq, updated_at, deleted_at, envelope_json FROM sync_records WHERE vault_id = ? AND entity_type = ? ORDER BY updated_at DESC"
      : "SELECT vault_id, record_id, entity_type, version, server_seq, updated_at, deleted_at, envelope_json FROM sync_records WHERE vault_id = ? AND entity_type = ? AND deleted_at IS NULL ORDER BY updated_at DESC";

    const res = await this.db.prepare(sql).bind(this.vaultId, entityType).all<SyncRecordRow>();
    const items: StoredItem<T>[] = [];
    for (const row of res.results) {
      try {
        const envelope = JSON.parse(row.envelope_json) as AeadEnvelope;
        const plain = await decryptPayload(this.dataKey, envelope, buildRecordAad(entityType, row.record_id));
        try {
          const parsed = schema.parse(JSON.parse(utf8Decode(plain)));
          items.push({
            data: parsed,
            version: row.version,
            updatedAt: row.updated_at,
            deletedAt: row.deleted_at,
          });
        } finally {
          plain.fill(0);
        }
      } catch {
        // Skip individual corrupted/incompatible records instead of failing the whole query.
      }
    }
    return items;
  }

  async get<T>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    recordId: string,
    options: { includeDeleted?: boolean } = {},
  ): Promise<StoredItem<T> | null> {
    this.assertAllowed(entityType);
    const row = await this.db
      .prepare(
        "SELECT vault_id, record_id, entity_type, version, server_seq, updated_at, deleted_at, envelope_json FROM sync_records WHERE vault_id = ? AND record_id = ? AND entity_type = ?",
      )
      .bind(this.vaultId, recordId, entityType)
      .first<SyncRecordRow>();
    if (!row) return null;
    if (!options.includeDeleted && row.deleted_at !== null) return null;

    const envelope = JSON.parse(row.envelope_json) as AeadEnvelope;
    const plain = await decryptPayload(this.dataKey, envelope, buildRecordAad(entityType, row.record_id));
    try {
      const parsed = schema.parse(JSON.parse(utf8Decode(plain)));
      return {
        data: parsed,
        version: row.version,
        updatedAt: row.updated_at,
        deletedAt: row.deleted_at,
      };
    } finally {
      plain.fill(0);
    }
  }

  async put<T extends { id: string }>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    value: T,
    options: { baseVersion?: number; deletedAt?: string | null; updatedAt?: string } = {},
  ): Promise<{ id: string; version: number; updatedAt: string }> {
    this.assertAllowed(entityType);
    const validated = schema.parse(value);
    const nowIso = options.updatedAt ?? new Date().toISOString();
    const deletedAt = options.deletedAt ?? null;
    const baseVersion = options.baseVersion ?? 0;
    const nextVersion = baseVersion + 1;

    const envelope = await encryptPayload(
      this.dataKey,
      utf8Encode(JSON.stringify(validated)),
      buildRecordAad(entityType, validated.id),
    );

    const res = await this.db
      .prepare(
        `
        INSERT INTO sync_records (vault_id, record_id, entity_type, version, server_seq, updated_at, deleted_at, envelope_json)
        SELECT ?1, ?2, ?3, ?4, (SELECT COALESCE(MAX(server_seq), 0) + 1 FROM sync_records WHERE vault_id = ?1), ?5, ?6, ?7
        WHERE ?8 = 0 OR EXISTS (SELECT 1 FROM sync_records WHERE vault_id = ?1 AND record_id = ?2)
        ON CONFLICT(vault_id, record_id) DO UPDATE SET
          version = MAX(sync_records.version + 1, excluded.version),
          server_seq = excluded.server_seq,
          updated_at = excluded.updated_at,
          deleted_at = excluded.deleted_at,
          envelope_json = excluded.envelope_json
        WHERE sync_records.version = ?8 AND sync_records.entity_type = excluded.entity_type
      `,
      )
      .bind(
        this.vaultId,
        validated.id,
        entityType,
        nextVersion,
        nowIso,
        deletedAt,
        JSON.stringify(envelope),
        baseVersion,
      )
      .run();

    if (res.meta.changes !== 1) {
      throw new Error("RECORD_CONFLICT");
    }

    return { id: validated.id, version: nextVersion, updatedAt: nowIso };
  }
}
