import {
  decryptPayload,
  encryptPayload,
  utf8Decode,
  utf8Encode,
  wipeBytes,
} from "@laifos/crypto";
import {
  aeadEnvelopeSchema,
  buildRecordAad,
  changeSchema,
  mergeChanges,
  type Change,
  type CloudFolderAdapter,
  type EncryptedRecord,
  type EntityType,
  type RemoteFileMeta,
} from "@laifos/core";
import { z, type ZodType, type ZodTypeDef } from "zod";
import type { McpVaultRepo, StoredItem } from "./mcp-repo.ts";
import {
  META_PATH,
  PUBLIC_META_SCHEMA,
  WorkerDropboxAdapter,
  type DropboxVaultMeta,
} from "./dropbox-client.ts";
import { loadR2Checkpoint, saveR2Checkpoint } from "./dropbox-r2-cache.ts";

export {
  createDropboxAdapter,
  readDropboxVaultMeta,
  refreshDropboxAccessToken,
  type DropboxVaultMeta,
} from "./dropbox-client.ts";
export { r2CheckpointKey } from "./dropbox-r2-cache.ts";

const BLOCKED_ENTITY_TYPES: ReadonlySet<string> = new Set(["vault_secrets"]);
const BATCH_SCHEMA = z.object({ publicKey: z.string(), changes: changeSchema.array() });
const SNAPSHOT_BATCH_SCHEMA = z.object({
  publicKey: z.string(),
  compactedFileIds: z.array(z.string()),
  changes: changeSchema.array(),
});
const DELTA_PATH = /^devices\/([a-f0-9-]+)\/delta-(\d+-[a-f0-9-]+)\.enc$/;
const SNAPSHOT_PATH = /^snapshots\/snapshot-(\d+-[a-f0-9-]+)\.enc$/;
const MAX_DOWNLOADS_PER_CALL = 24;
const BURST_CACHE_MS = 5_000;

const encode = (value: unknown) => utf8Encode(JSON.stringify(value));
const decode = (bytes: Uint8Array): unknown => JSON.parse(utf8Decode(bytes));

export class DropboxVaultMcpRepo implements McpVaultRepo {
  private readonly adapter: CloudFolderAdapter;
  private readonly dataKey: CryptoKey;
  private readonly deviceId: string;
  private readonly blobs?: R2Bucket;
  private readonly vaultId?: string;
  private cachedMeta: DropboxVaultMeta | null = null;
  private cachedMerged: Map<string, Change> | null = null;
  private cachedProcessedIds: Set<string> = new Set();
  private cachedCursor?: string;
  private loadingPromise: Promise<{ meta: DropboxVaultMeta; merged: Map<string, Change> }> | null = null;

  constructor(
    adapter: CloudFolderAdapter,
    dataKey: CryptoKey,
    deviceId: string,
    options?: { blobs?: R2Bucket; vaultId?: string },
  ) {
    this.adapter = adapter;
    this.dataKey = dataKey;
    this.deviceId = deviceId;
    this.blobs = options?.blobs;
    this.vaultId = options?.vaultId;
  }

  private assertAllowed(entityType: EntityType): void {
    if (BLOCKED_ENTITY_TYPES.has(entityType)) {
      throw new Error(`Entity type "${entityType}" is blocked from MCP access.`);
    }
  }

  private ensureLoaded(): Promise<{ meta: DropboxVaultMeta; merged: Map<string, Change> }> {
    if (this.cachedMeta && this.cachedMerged) {
      return Promise.resolve({ meta: this.cachedMeta, merged: this.cachedMerged });
    }
    this.loadingPromise ??= this.loadOnce().finally(() => {
      this.loadingPromise = null;
    });
    return this.loadingPromise;
  }

  private async loadOnce(): Promise<{ meta: DropboxVaultMeta; merged: Map<string, Change> }> {
    const checkpoint = await loadR2Checkpoint(this.blobs, this.vaultId, this.dataKey);
    const processedIds = new Set<string>(checkpoint?.processedFileIds ?? []);
    const allChanges: Change[] = checkpoint ? [...checkpoint.changes] : [];

    if (
      checkpoint?.dropboxCursor &&
      checkpoint.checkedAtMs &&
      Date.now() - checkpoint.checkedAtMs < BURST_CACHE_MS
    ) {
      const merged = new Map<string, Change>(checkpoint.changes.map((c) => [c.record.id, c]));
      this.cachedMeta = checkpoint.meta;
      this.cachedMerged = merged;
      this.cachedProcessedIds = processedIds;
      this.cachedCursor = checkpoint.dropboxCursor;
      return { meta: checkpoint.meta, merged };
    }

    let files: RemoteFileMeta[];
    let nextCursor: string | undefined;
    if (this.adapter instanceof WorkerDropboxAdapter) {
      const listed = await this.adapter.listFilesWithCursor(checkpoint?.dropboxCursor);
      files = listed.files;
      nextCursor = listed.cursor;
    } else {
      files = await this.adapter.listFiles();
    }

    let meta = checkpoint?.meta ?? null;
    if (!meta) {
      const metaFile = files.find((f) => f.path === META_PATH);
      if (!metaFile) throw new Error("DROPBOX_VAULT_META_NOT_FOUND");
      meta = PUBLIC_META_SCHEMA.parse(decode(await this.adapter.readFile(metaFile.id)));
    }

    const snapshots = files
      .filter((f) => SNAPSHOT_PATH.test(f.path) && !processedIds.has(f.id))
      .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
    const deltas = files
      .filter((f) => DELTA_PATH.test(f.path) && !processedIds.has(f.id))
      .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));

    const compactedIds = new Set<string>();
    let budget = MAX_DOWNLOADS_PER_CALL;
    let downloadedAny = false;

    const snapToFetch = snapshots.slice(0, budget);
    budget -= snapToFetch.length;
    for (let i = 0; i < snapToFetch.length; i += 2) {
      const chunk = snapToFetch.slice(i, i + 2);
      const raws = await Promise.all(chunk.map((f) => this.adapter.readFile(f.id)));
      for (const [idx, file] of chunk.entries()) {
        const match = SNAPSHOT_PATH.exec(file.path)!;
        const env = aeadEnvelopeSchema.parse(decode(raws[idx]!));
        const plain = await decryptPayload(this.dataKey, env, `laifos-v1|snapshot|${meta.vaultId}|${match[1]}`);
        try {
          const parsed = SNAPSHOT_BATCH_SCHEMA.parse(decode(plain));
          if (parsed.publicKey !== meta.sealedBoxPublicKey) continue;
          for (const oldId of parsed.compactedFileIds) compactedIds.add(oldId);
          for (const ch of parsed.changes) {
            if (BLOCKED_ENTITY_TYPES.has(ch.record.entityType)) continue;
            allChanges.push(ch.deviceId ? ch : { ...ch, deviceId: match[1] });
          }
          processedIds.add(file.id);
          downloadedAny = true;
        } finally {
          wipeBytes(plain);
        }
      }
    }

    const remainingDeltas = deltas.filter((f) => !compactedIds.has(f.id));
    const activeDeltas = remainingDeltas.slice(0, budget);
    for (let i = 0; i < activeDeltas.length; i += 2) {
      const chunk = activeDeltas.slice(i, i + 2);
      const raws = await Promise.all(chunk.map((f) => this.adapter.readFile(f.id)));
      for (const [idx, file] of chunk.entries()) {
        const match = DELTA_PATH.exec(file.path)!;
        const env = aeadEnvelopeSchema.parse(decode(raws[idx]!));
        const plain = await decryptPayload(this.dataKey, env, `laifos-v1|delta|${meta.vaultId}|${match[1]}|${match[2]}`);
        try {
          const parsed = BATCH_SCHEMA.parse(decode(plain));
          if (parsed.publicKey !== meta.sealedBoxPublicKey) continue;
          for (const ch of parsed.changes) {
            if (BLOCKED_ENTITY_TYPES.has(ch.record.entityType)) continue;
            allChanges.push(ch.deviceId ? ch : { ...ch, deviceId: match[1] });
          }
          processedIds.add(file.id);
          downloadedAny = true;
        } finally {
          wipeBytes(plain);
        }
      }
    }

    const mergedList = await mergeChanges(this.dataKey, allChanges);
    const merged = new Map<string, Change>(mergedList.map((c) => [c.record.id, c]));
    const fullyCaughtUp =
      snapToFetch.length === snapshots.length && activeDeltas.length === remainingDeltas.length;
    const cursorToSave = fullyCaughtUp ? nextCursor : checkpoint?.dropboxCursor;

    this.cachedMeta = meta;
    this.cachedMerged = merged;
    this.cachedProcessedIds = processedIds;
    this.cachedCursor = cursorToSave;

    if (downloadedAny || !checkpoint || cursorToSave !== checkpoint?.dropboxCursor) {
      await saveR2Checkpoint(this.blobs, this.vaultId, this.dataKey, meta, processedIds, merged, cursorToSave);
    }

    return { meta, merged };
  }

  async list<T>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    options: { includeDeleted?: boolean } = {},
  ): Promise<StoredItem<T>[]> {
    this.assertAllowed(entityType);
    const { merged } = await this.ensureLoaded();
    const out: StoredItem<T>[] = [];
    for (const change of merged.values()) {
      const rec = change.record;
      if (rec.entityType !== entityType) continue;
      if (!options.includeDeleted && rec.deletedAt !== null) continue;
      try {
        const plain = await decryptPayload(this.dataKey, rec.envelope, buildRecordAad(entityType, rec.id));
        try {
          out.push({
            data: schema.parse(JSON.parse(utf8Decode(plain))),
            version: rec.version,
            updatedAt: rec.updatedAt,
            deletedAt: rec.deletedAt,
          });
        } finally {
          wipeBytes(plain);
        }
      } catch {
        // Skip unreadable record
      }
    }
    return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get<T>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    recordId: string,
    options: { includeDeleted?: boolean } = {},
  ): Promise<StoredItem<T> | null> {
    this.assertAllowed(entityType);
    const { merged } = await this.ensureLoaded();
    const change = merged.get(recordId);
    if (!change) return null;
    const rec = change.record;
    if (rec.entityType !== entityType) return null;
    if (!options.includeDeleted && rec.deletedAt !== null) return null;

    const plain = await decryptPayload(this.dataKey, rec.envelope, buildRecordAad(entityType, rec.id));
    try {
      return {
        data: schema.parse(JSON.parse(utf8Decode(plain))),
        version: rec.version,
        updatedAt: rec.updatedAt,
        deletedAt: rec.deletedAt,
      };
    } finally {
      wipeBytes(plain);
    }
  }

  async put<T extends { id: string }>(
    entityType: EntityType,
    schema: ZodType<T, ZodTypeDef, unknown>,
    value: T,
    options: { baseVersion?: number; deletedAt?: string | null; updatedAt?: string } = {},
  ): Promise<{ id: string; version: number; updatedAt: string }> {
    this.assertAllowed(entityType);
    const { meta, merged } = await this.ensureLoaded();
    const validated = schema.parse(value);
    const existing = merged.get(validated.id);
    if (existing && existing.record.entityType !== entityType) throw new Error("RECORD_CONFLICT");
    if (options.baseVersion !== undefined && options.baseVersion !== (existing?.record.version ?? 0)) {
      throw new Error("RECORD_CONFLICT");
    }
    const nowIso = options.updatedAt ?? new Date().toISOString();
    const deletedAt = options.deletedAt ?? null;
    const nextVersion = (existing?.record.version ?? options.baseVersion ?? 0) + 1;

    const envelope = await encryptPayload(this.dataKey, utf8Encode(JSON.stringify(validated)), buildRecordAad(entityType, validated.id));
    const record: EncryptedRecord = { id: validated.id, entityType, version: nextVersion, updatedAt: nowIso, deletedAt, envelope };
    const ancestors = existing ? [...existing.ancestors] : [];
    if (existing && entityType === "journal_entry") ancestors.push(existing.record.envelope.iv);
    const change: Change = { record, ancestors, deviceId: this.deviceId };

    const batchId = `${Date.now()}-${crypto.randomUUID()}`;
    const aad = `laifos-v1|delta|${meta.vaultId}|${this.deviceId}|${batchId}`;
    const deltaEnvelope = await encryptPayload(this.dataKey, encode({ publicKey: meta.sealedBoxPublicKey, changes: [change] }), aad);
    const written = await this.adapter.writeFile(`devices/${this.deviceId}/delta-${batchId}.enc`, encode(deltaEnvelope));

    merged.set(validated.id, change);
    this.cachedProcessedIds.add(written.id);
    await saveR2Checkpoint(this.blobs, this.vaultId, this.dataKey, meta, this.cachedProcessedIds, merged, this.cachedCursor);
    return { id: validated.id, version: nextVersion, updatedAt: nowIso };
  }
}
