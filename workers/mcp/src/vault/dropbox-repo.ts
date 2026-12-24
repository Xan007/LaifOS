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
  vaultMetaSchema,
  type Change,
  type CloudFolderAdapter,
  type EncryptedRecord,
  type EntityType,
  type RemoteFileMeta,
} from "@laifos/core";
import { z, type ZodType, type ZodTypeDef } from "zod";
import type { McpVaultRepo, StoredItem } from "./mcp-repo.ts";

const BLOCKED_ENTITY_TYPES: ReadonlySet<string> = new Set(["vault_secrets"]);
const META_PATH = "vault-meta.json";
const PUBLIC_META_SCHEMA = vaultMetaSchema.omit({ createdAt: true }).strict();
const BATCH_SCHEMA = z.object({ publicKey: z.string(), changes: changeSchema.array() });
const SNAPSHOT_BATCH_SCHEMA = z.object({
  publicKey: z.string(),
  compactedFileIds: z.array(z.string()),
  changes: changeSchema.array(),
});
const DELTA_PATH = /^devices\/([a-f0-9-]+)\/delta-(\d+-[a-f0-9-]+)\.enc$/;
const SNAPSHOT_PATH = /^snapshots\/snapshot-(\d+-[a-f0-9-]+)\.enc$/;

export type DropboxVaultMeta = z.infer<typeof PUBLIC_META_SCHEMA>;

const encode = (value: unknown) => utf8Encode(JSON.stringify(value));
const decode = (bytes: Uint8Array): unknown => JSON.parse(utf8Decode(bytes));

const tokenCache = new Map<string, { token: string; expiresAt: number }>();

/** Exchanges a Dropbox offline refresh_token for a short-lived access_token (cached ~3.5h in isolate RAM). */
export async function refreshDropboxAccessToken(
  refreshToken: string,
  clientId: string,
  forceRefresh = false,
): Promise<string> {
  const cacheKey = `${clientId}:${refreshToken.slice(-16)}`;
  const cached = tokenCache.get(cacheKey);
  if (!forceRefresh && cached && cached.expiresAt > Date.now() + 60_000) {
    return cached.token;
  }

  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
    client_id: clientId,
  });
  const res = await fetch("https://api.dropboxapi.com/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) {
    throw new Error("DROPBOX_TOKEN_REFRESH_FAILED");
  }
  const data = (await res.json()) as { access_token?: unknown; expires_in?: unknown };
  if (typeof data.access_token !== "string" || !data.access_token) {
    throw new Error("DROPBOX_TOKEN_REFRESH_FAILED");
  }
  const expiresInSec = typeof data.expires_in === "number" && data.expires_in > 120 ? data.expires_in : 10_800;
  tokenCache.set(cacheKey, { token: data.access_token, expiresAt: Date.now() + expiresInSec * 1000 });
  return data.access_token;
}

const dbxFileSchema = z.object({
  id: z.string(),
  path_display: z.string(),
  size: z.number(),
  server_modified: z.string(),
});

function toRemoteMeta(raw: unknown): RemoteFileMeta {
  const entry = dbxFileSchema.parse(raw);
  return {
    id: entry.id,
    path: entry.path_display.replace(/^\/+/, ""),
    size: entry.size,
    modifiedAt: entry.server_modified,
  };
}

function dbxPath(value: string): string {
  if (value.startsWith("id:")) return value;
  const clean = value.replace(/^\/+/, "");
  if (!/^[a-zA-Z0-9_./-]+$/.test(clean) || clean.includes("..")) {
    throw new Error("INVALID_DROPBOX_PATH");
  }
  return "/" + clean;
}

/**
 * Cloudflare Workers-native Dropbox adapter (avoids browser-only `cache: "no-store"`
 * and `credentials: "omit"` options that throw in workerd).
 */
class WorkerDropboxAdapter implements CloudFolderAdapter {
  private token: string;
  private readonly refreshToken: string;
  private readonly clientId: string;

  constructor(token: string, refreshToken: string, clientId: string) {
    this.token = token;
    this.refreshToken = refreshToken;
    this.clientId = clientId;
  }

  private async fetchWithAuth(url: string, init: RequestInit): Promise<Response> {
    const run = async (accessToken: string) => {
      const headers = new Headers(init.headers);
      headers.set("Authorization", `Bearer ${accessToken}`);
      return fetch(url, { ...init, headers });
    };
    let res = await run(this.token);
    if (res.status === 401) {
      this.token = await refreshDropboxAccessToken(this.refreshToken, this.clientId, true);
      res = await run(this.token);
    }
    if (res.status === 429) {
      const retrySec = Math.min(Number(res.headers.get("Retry-After") ?? "1") || 1, 3);
      await new Promise((r) => setTimeout(r, retrySec * 1000));
      res = await run(this.token);
    }
    if (!res.ok) {
      throw new Error(`DROPBOX_HTTP_${res.status}`);
    }
    return res;
  }

  async listFilesWithCursor(
    previousCursor?: string,
  ): Promise<{ files: RemoteFileMeta[]; cursor: string; reset: boolean }> {
    const files: RemoteFileMeta[] = [];
    let cursor = previousCursor ?? "";
    let reset = false;
    let first = true;
    do {
      const endpoint = cursor
        ? "https://api.dropboxapi.com/2/files/list_folder/continue"
        : "https://api.dropboxapi.com/2/files/list_folder";
      const body = cursor ? { cursor } : { path: "", recursive: true, limit: 2000 };
      let res: Response;
      try {
        res = await this.fetchWithAuth(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });
      } catch (err) {
        // If a saved cursor expired (409 reset), fall back to full list_folder once
        if (first && previousCursor) {
          cursor = "";
          reset = true;
          first = false;
          continue;
        }
        throw err;
      }
      first = false;
      const page = z
        .object({
          entries: z.array(z.object({ ".tag": z.string() }).passthrough()),
          cursor: z.string(),
          has_more: z.boolean(),
        })
        .parse(await res.json());
      for (const item of page.entries) {
        if (item[".tag"] === "file") {
          files.push(toRemoteMeta(item));
        }
      }
      cursor = page.cursor;
      if (!page.has_more) break;
    } while (cursor);
    return { files, cursor, reset };
  }

  async listFiles(prefix = ""): Promise<RemoteFileMeta[]> {
    const cleanPrefix = prefix.replace(/^\/+/, "");
    const { files } = await this.listFilesWithCursor();
    return cleanPrefix ? files.filter((f) => f.path.startsWith(cleanPrefix)) : files;
  }

  async readFile(id: string): Promise<Uint8Array> {
    const res = await this.fetchWithAuth("https://content.dropboxapi.com/2/files/download", {
      method: "POST",
      headers: { "Dropbox-API-Arg": JSON.stringify({ path: dbxPath(id) }) },
    });
    return new Uint8Array(await res.arrayBuffer());
  }

  async writeFile(name: string, bytes: Uint8Array): Promise<RemoteFileMeta> {
    const args = { path: dbxPath(name), mode: "add", autorename: false, strict_conflict: true };
    const res = await this.fetchWithAuth("https://content.dropboxapi.com/2/files/upload", {
      method: "POST",
      headers: {
        "Dropbox-API-Arg": JSON.stringify(args),
        "Content-Type": "application/octet-stream",
      },
      body: new Uint8Array(bytes),
    });
    return toRemoteMeta(await res.json());
  }

  async deleteFile(id: string): Promise<void> {
    await this.fetchWithAuth("https://api.dropboxapi.com/2/files/delete_v2", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: dbxPath(id) }),
    });
  }
}

/** Creates a Workers-native Dropbox adapter with automatic token refresh on 401. */
export async function createDropboxAdapter(
  refreshToken: string,
  clientId: string,
): Promise<CloudFolderAdapter> {
  const token = await refreshDropboxAccessToken(refreshToken, clientId);
  return new WorkerDropboxAdapter(token, refreshToken, clientId);
}

/** Downloads and validates `vault-meta.json` from the user's Dropbox app folder. */
export async function readDropboxVaultMeta(adapter: CloudFolderAdapter): Promise<DropboxVaultMeta> {
  const files = await adapter.listFiles();
  const metaFile = files.find((f) => f.path === META_PATH);
  if (!metaFile) throw new Error("DROPBOX_VAULT_META_NOT_FOUND");
  const raw = await adapter.readFile(metaFile.id);
  return PUBLIC_META_SCHEMA.parse(decode(raw));
}

/**
 * E2EE repository operating directly against a LaifOS Dropbox folder
 * (`vault-meta.json`, `snapshots/*.enc`, `devices/<deviceId>/delta-*.enc`).
 *
 * Uses the exact same encryption, AAD, and causal merge logic (`mergeChanges`)
 * as PC and Android so writes sync back cleanly with zero conflicts and zero
 * Cloudflare lock-in.
 */
const MAX_DOWNLOADS_PER_CALL = 24; // Safely under Cloudflare Workers Free 50-subrequest limit
const BURST_CACHE_MS = 5_000; // Skip redundant Dropbox list_folder within 5s multi-tool bursts

const checkpointSchema = z.object({
  v: z.literal(1),
  meta: PUBLIC_META_SCHEMA,
  processedFileIds: z.array(z.string()),
  changes: changeSchema.array(),
  dropboxCursor: z.string().optional(),
  checkedAtMs: z.number().optional(),
});

export function r2CheckpointKey(vaultId: string): string {
  return `mcp-cache/${vaultId}/checkpoint.enc`;
}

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

  private async loadR2Checkpoint(): Promise<z.infer<typeof checkpointSchema> | null> {
    if (!this.blobs || !this.vaultId) return null;
    try {
      const obj = await this.blobs.get(r2CheckpointKey(this.vaultId));
      if (!obj) return null;
      const env = aeadEnvelopeSchema.parse(JSON.parse(await obj.text()));
      const plain = await decryptPayload(
        this.dataKey,
        env,
        `laifos-mcp-v1|r2-cache|${this.vaultId}`,
      );
      try {
        return checkpointSchema.parse(decode(plain));
      } finally {
        wipeBytes(plain);
      }
    } catch {
      return null;
    }
  }

  private async saveR2Checkpoint(
    meta: DropboxVaultMeta,
    processedIds: Set<string>,
    merged: Map<string, Change>,
    dropboxCursor?: string,
  ): Promise<void> {
    if (!this.blobs || !this.vaultId) return;
    try {
      const payload = encode({
        v: 1,
        meta,
        processedFileIds: [...processedIds],
        changes: [...merged.values()],
        ...(dropboxCursor ? { dropboxCursor } : {}),
        checkedAtMs: Date.now(),
      });
      const env = await encryptPayload(
        this.dataKey,
        payload,
        `laifos-mcp-v1|r2-cache|${this.vaultId}`,
      );
      await this.blobs.put(r2CheckpointKey(this.vaultId), JSON.stringify(env));
    } catch {
      // Cache persistence is best-effort; never fail a tool call on cache write.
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
    const checkpoint = await this.loadR2Checkpoint();
    const processedIds = new Set<string>(checkpoint?.processedFileIds ?? []);
    const allChanges: Change[] = checkpoint ? [...checkpoint.changes] : [];

    // Fast path: if a caught-up checkpoint was verified <5s ago (multi-tool Gemini turn), serve straight from R2!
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
        const plain = await decryptPayload(
          this.dataKey,
          env,
          `laifos-v1|snapshot|${meta.vaultId}|${match[1]}`,
        );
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
        const plain = await decryptPayload(
          this.dataKey,
          env,
          `laifos-v1|delta|${meta.vaultId}|${match[1]}|${match[2]}`,
        );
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

    // Only advance dropboxCursor when every pending file from this listing was ingested
    const fullyCaughtUp =
      snapToFetch.length === snapshots.length && activeDeltas.length === remainingDeltas.length;
    const cursorToSave = fullyCaughtUp ? nextCursor : checkpoint?.dropboxCursor;

    this.cachedMeta = meta;
    this.cachedMerged = merged;
    this.cachedProcessedIds = processedIds;
    this.cachedCursor = cursorToSave;

    if (downloadedAny || !checkpoint || cursorToSave !== checkpoint?.dropboxCursor) {
      await this.saveR2Checkpoint(meta, processedIds, merged, cursorToSave);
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
        const plain = await decryptPayload(
          this.dataKey,
          rec.envelope,
          buildRecordAad(entityType, rec.id),
        );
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

    const plain = await decryptPayload(
      this.dataKey,
      rec.envelope,
      buildRecordAad(entityType, rec.id),
    );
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
    const nowIso = options.updatedAt ?? new Date().toISOString();
    const deletedAt = options.deletedAt ?? null;
    const nextVersion = (existing?.record.version ?? options.baseVersion ?? 0) + 1;

    const envelope = await encryptPayload(
      this.dataKey,
      utf8Encode(JSON.stringify(validated)),
      buildRecordAad(entityType, validated.id),
    );

    const record: EncryptedRecord = {
      id: validated.id,
      entityType,
      version: nextVersion,
      updatedAt: nowIso,
      deletedAt,
      envelope,
    };

    const ancestors = existing ? [...existing.ancestors] : [];
    if (existing && entityType === "journal_entry") {
      ancestors.push(existing.record.envelope.iv);
    }
    const change: Change = { record, ancestors, deviceId: this.deviceId };

    const batchId = `${Date.now()}-${crypto.randomUUID()}`;
    const aad = `laifos-v1|delta|${meta.vaultId}|${this.deviceId}|${batchId}`;
    const deltaEnvelope = await encryptPayload(
      this.dataKey,
      encode({ publicKey: meta.sealedBoxPublicKey, changes: [change] }),
      aad,
    );

    const written = await this.adapter.writeFile(
      `devices/${this.deviceId}/delta-${batchId}.enc`,
      encode(deltaEnvelope),
    );

    merged.set(validated.id, change);
    this.cachedProcessedIds.add(written.id);
    await this.saveR2Checkpoint(meta, this.cachedProcessedIds, merged, this.cachedCursor);
    return { id: validated.id, version: nextVersion, updatedAt: nowIso };
  }
}
