import { blobIds, EntityProfile } from "@laifos/entities";
import type { StoredBlob } from "../storage/storage-adapter.ts";
import { z } from "zod";
import { encryptPayload, decryptPayload, utf8Encode, utf8Decode, wipeBytes } from "@laifos/crypto";
import { vaultMetaSchema, aeadEnvelopeSchema, type VaultMeta } from "../schemas/vault.ts";
import type { IndexedDbVaultAdapter } from "../storage/indexeddb-adapter.ts";
import type { VaultManager } from "../vault/vault-session.ts";
import { validateRecord } from "../vault/staging.ts";
import {
  computeRateLimitBackoffMs,
  isRateLimitError,
  isTransientCloudError,
  type CloudFolderAdapter,
  type FolderCredentials,
  type FolderKind,
  type FolderState,
  type RemoteFileMeta,
} from "./cloud-folder.ts";
import { changeSchema, localChanges, mergeChanges, type Change } from "./folder-merge.ts";

const metaPath = "vault-meta.json";
const publicSchema = vaultMetaSchema.omit({ createdAt: true }).strict();
const batch = z.object({ publicKey: z.string(), changes: changeSchema.array() });
const snapshotBatch = z.object({
  publicKey: z.string(),
  compactedFileIds: z.array(z.string()),
  changes: changeSchema.array(),
});
const deltaPath = /^devices\/([a-f0-9-]+)\/delta-(\d+-[a-f0-9-]+)\.enc$/;
const snapshotPath = /^snapshots\/snapshot-(\d+-[a-f0-9-]+)\.enc$/;
const encode = (value: unknown) => utf8Encode(JSON.stringify(value));
const decode = (bytes: Uint8Array): unknown => JSON.parse(utf8Decode(bytes));

export interface CompactCloudFolderResult {
  compacted: boolean;
  snapshotId?: string;
  removedFiles: number;
}

export type RestoreProgress =
  | { stage: "listing" | "password" | "checking" | "saving" }
  | { stage: "changes" | "assets"; done: number; total: number };

export interface RestoreOptions {
  signal?: AbortSignal;
  onProgress?: (progress: RestoreProgress) => void;
}

async function metadata(adapter: CloudFolderAdapter, inventory?: RemoteFileMeta[]) {
  const files = inventory ?? await adapter.listFiles();
  const matches = files.filter(f => f.path === metaPath);
  if (matches.length > 1 || (!matches.length && files.some(f => deltaPath.test(f.path))))
    throw new Error("No se pudo identificar una única bóveda en esta carpeta.");
  return matches[0] ? publicSchema.parse(decode(await adapter.readFile(matches[0].id))) : null;
}

function initial(meta: VaultMeta, provider: FolderKind, credentials?: FolderCredentials): FolderState {
  return { provider, credentials, vaultId: meta.vaultId, deviceId: crypto.randomUUID(),
    heads: [], processedFileIds: [], lastSyncedAt: null };
}

function checkpoint(state: FolderState, changes: Change[], ids: Set<string>): FolderState {
  return { ...state, processedFileIds: [...ids], lastSyncedAt: new Date().toISOString(),
    heads: changes.map(({record, ancestors}) => ({ id: record.id, iv: record.envelope.iv, ancestors })) };
}

function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
  if (!ms || ms <= 0) return Promise.resolve();
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(signal?.reason ?? new DOMException("Aborted", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function readWithRetry<T>(
  item: T,
  load: (item: T) => Promise<Uint8Array>,
  signal?: AbortSignal,
  onRateLimit?: () => void,
): Promise<Uint8Array> {
  const maxRetries = 5;
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      return await load(item);
    } catch (err) {
      if (signal?.aborted || !isTransientCloudError(err) || attempt >= maxRetries) throw err;
      if (isRateLimitError(err)) onRateLimit?.();
      const delayMs = isRateLimitError(err)
        ? Math.min(computeRateLimitBackoffMs(attempt, err.retryAfterSeconds), 15_000)
        : Math.min(1_000 * 2 ** attempt, 12_000);
      await abortableSleep(delayMs, signal);
    }
  }
}

// Bound memory and parallel requests while preserving provider order for validation.
// Adapts concurrency down if the provider rate-limits during a long restore (160+ files).
async function* downloads<T>(items: T[], load: (item: T) => Promise<Uint8Array>, options?: RestoreOptions) {
  let width = options ? 4 : 1;
  const throttle = () => {
    width = 1;
  };
  for (let i = 0; i < items.length; ) {
    options?.signal?.throwIfAborted();
    const chunk = items.slice(i, i + width);
    const data = await Promise.all(
      chunk.map((item) => readWithRetry(item, load, options?.signal, throttle)),
    );
    i += chunk.length;
    for (const [index, item] of chunk.entries()) {
      options?.signal?.throwIfAborted();
      yield { item, raw: data[index]! };
    }
  }
}

async function pull(adapter: CloudFolderAdapter, key: CryptoKey, meta: VaultMeta, ids: Set<string>,
  inventory?: RemoteFileMeta[], options?: RestoreOptions) {
  const changes: Change[] = [];
  const files = inventory ?? await adapter.listFiles();
  const snapshotFiles = files.filter(f => f.path.startsWith("snapshots/"));
  const deltaFiles = files.filter(f => f.path.startsWith("devices/"));
  const pending = (files: RemoteFileMeta[], pattern: RegExp) => files.filter(file => {
    if (ids.has(file.id)) return false;
    if (pattern.test(file.path)) return true;
    if (file.path.endsWith(".enc")) throw new Error("Nombre de archivo inválido.");
    return false;
  });
  const snapshots = pending(snapshotFiles, snapshotPath);
  const deltas = pending(deltaFiles, deltaPath);
  const total = snapshots.length + deltas.length;
  let done = 0;
  const progress = () => options?.onProgress?.({ stage: "changes", done, total });
  progress();
  const read = (file: RemoteFileMeta) => adapter.readFile(file.id);
  const present = new Set([...snapshotFiles, ...deltaFiles].map(file => file.id));
  const compactedBySnapshot = new Set<string>();

  for await (const { item: file, raw } of downloads(snapshots, read, options)) {
    const match = snapshotPath.exec(file.path)!;
    const envelope = aeadEnvelopeSchema.parse(decode(raw));
    const bytes = await decryptPayload(key, envelope, "laifos-v1|snapshot|" + meta.vaultId + "|" + match[1]);
    try {
      const data = snapshotBatch.parse(decode(bytes));
      if (data.publicKey !== meta.sealedBoxPublicKey) throw new Error("La clave pública no coincide.");
      for (const change of data.changes) {
        await validateRecord(key, change.record);
        changes.push(change.deviceId ? change : { ...change, deviceId: match[1] });
      }
      for (const oldId of data.compactedFileIds) compactedBySnapshot.add(oldId);
      ids.add(file.id);
      done++;
      progress();
    } finally { wipeBytes(bytes); }
  }

  for (const id of ids) {
    if (!present.has(id) && !compactedBySnapshot.has(id)) {
      throw new Error("Faltan cambios en la nube. Revisa tu carpeta.");
    }
  }
  for (const oldId of compactedBySnapshot) {
    if (!present.has(oldId)) ids.delete(oldId);
  }

  for await (const { item: file, raw } of downloads(deltas, read, options)) {
    const match = deltaPath.exec(file.path)!;
    const envelope = aeadEnvelopeSchema.parse(decode(raw));
    const bytes = await decryptPayload(key, envelope, "laifos-v1|delta|" + meta.vaultId + "|" + match[1] + "|" + match[2]);
    try {
      const data = batch.parse(decode(bytes));
      if (data.publicKey !== meta.sealedBoxPublicKey) throw new Error("La clave pública no coincide.");
      for (const change of data.changes) {
        await validateRecord(key, change.record);
        changes.push(change.deviceId ? change : { ...change, deviceId: match[1] });
      }
      ids.add(file.id);
      done++;
      progress();
    } finally { wipeBytes(bytes); }
  }
  return changes;
}

async function assetIds(key: CryptoKey, changes: Change[]) {
  const profiles = [];
  for (const {record} of changes) {
    if (record.entityType === "entity") profiles.push(EntityProfile.parse(await validateRecord(key, record)));
  }
  return blobIds(profiles);
}

async function missingAssets(adapter: CloudFolderAdapter, key: CryptoKey, changes: Change[], storage?: IndexedDbVaultAdapter, options?: RestoreOptions) {
  const assets: StoredBlob[] = [];
  const missing: string[] = [];
  for (const id of await assetIds(key, changes)) {
    if (!await storage?.getBlob(id)) missing.push(id);
  }
  const progress = () => options?.onProgress?.({ stage: "assets", done: assets.length, total: missing.length });
  if (missing.length) progress();
  for await (const { item: id, raw } of downloads(missing, id => adapter.readFile(blobPath(id)), options)) {
    if (raw.length > 5 * 1024 * 1024) throw new Error("Archivo demasiado grande.");
    const envelope = aeadEnvelopeSchema.parse(decode(raw));
    wipeBytes(await decryptPayload(key, envelope, "laifos-v1|blob|" + id));
    assets.push({ id, envelope });
    progress();
  }
  return assets;
}

export class CloudFolderSyncEngine {
  private running?: Promise<number>;
  constructor(private options: { storage: IndexedDbVaultAdapter; manager: VaultManager }) {}

  async registerCloudFolderVault(adapter: CloudFolderAdapter, provider: FolderKind, credentials?: FolderCredentials) {
    const {storage, manager} = this.options;
    const meta = await manager.getMeta();
    if (!meta || !manager.isUnlocked() || await storage.getSyncState()) throw new Error("Revisa tu bóveda local.");
    const prior = await storage.folder.load();
    if (prior && prior.provider !== provider) throw new Error("Desconecta primero la otra nube.");
    const remote = await metadata(adapter);
    if (!remote) {
      if (prior) throw new Error("No encontramos tu bóveda en esta cuenta.");
      const {createdAt: _created, ...fields} = vaultMetaSchema.parse(meta);
      await adapter.writeFile(metaPath, encode(fields), "application/json");
    } else this.check(meta, remote);
    const state = prior ? { ...prior, credentials } : initial(meta, provider, credentials);
    await storage.folder.save(state, { start: true, seed: !prior });
    await this.syncNow(adapter);
  }

  private check(meta: VaultMeta, remote: z.infer<typeof publicSchema> | null) {
    if (!remote || remote.vaultId !== meta.vaultId || remote.authVerifierHash !== meta.authVerifierHash ||
      remote.sealedBoxPublicKey !== meta.sealedBoxPublicKey || remote.salt !== meta.salt ||
      JSON.stringify(remote.kdfParams) !== JSON.stringify(meta.kdfParams))
      throw new Error("La carpeta no corresponde a esta bóveda. No se modificaron tus datos.");
  }

  async connectCloudFolderVault(adapter: CloudFolderAdapter, password: string,
    provider: FolderKind = "dropbox", credentials?: FolderCredentials, options: RestoreOptions = {}) {
    const {storage, manager} = this.options;
    if (await manager.hasVault()) throw new Error("Ya existe una bóveda en este dispositivo.");
    options.signal?.throwIfAborted();
    options.onProgress?.({ stage: "listing" });
    const inventory = await adapter.listFiles();
    const remote = await metadata(adapter, inventory);
    options.signal?.throwIfAborted();
    options.onProgress?.({ stage: "password" });
    if (!remote) throw new Error("No encontramos una bóveda en esta cuenta.");
    const meta = { ...remote, createdAt: remote.updatedAt };
    let state = initial(meta, provider, credentials);
    const assets: StoredBlob[] = [];
    await manager.restoreFromCloudSync(meta, password, async key => {
      const ids = new Set<string>();
      const merged = await mergeChanges(key, await pull(adapter, key, meta, ids, inventory, options));
      assets.push(...await missingAssets(adapter, key, merged, undefined, options));
      options.signal?.throwIfAborted();
      options.onProgress?.({ stage: "checking" });
      state = checkpoint(state, merged, ids);
      return merged.map(c => c.record);
    }, assets, () => {
      options.signal?.throwIfAborted();
      options.onProgress?.({ stage: "saving" });
    });
    await storage.folder.save(state, { start: true });
  }

  syncNow(adapter: CloudFolderAdapter) {
    return this.running ??= this.run(adapter).finally(() => { this.running = undefined; });
  }

  private async run(adapter: CloudFolderAdapter) {
    const {manager, storage} = this.options;
    const signal = manager.signal;
    const key = manager.getDataKey();
    const state = await storage.folder.load();
    const meta = await manager.getMeta();
    if (!state || !meta || state.vaultId !== meta.vaultId) throw new Error("Conecta tu bóveda.");
    this.check(meta, await metadata(adapter));
    const ids = new Set(state.processedFileIds);
    const remote = await pull(adapter, key, meta, ids);
    signal.throwIfAborted();
    const before = await storage.listRecords();
    const local = localChanges(before, state);
    const merged = await mergeChanges(key, [...local, ...remote]);
    const pending = new Set((await storage.listSyncOutbox()).map(item => item.recordId));
    const heads = new Map(state.heads.map(h => [h.id, h.iv]));
    const changes = local.filter(({record}) => pending.has(record.id) || heads.get(record.id) !== record.envelope.iv);
    const assets = await missingAssets(adapter, key, merged, storage);
    const uploads = await assetIds(key, changes);
    if (uploads.length) {
      const paths = new Set((await adapter.listFiles("blobs/")).map(file => file.path));
      for (const id of uploads) {
        const path = blobPath(id);
        if (paths.has(path)) continue;
        const blob = await storage.getBlob(id);
        if (!blob) throw new Error("Falta un archivo de la entidad.");
        signal.throwIfAborted();
        await adapter.writeFile(path, encode(blob.envelope));
      }
    }
    if (changes.length) {
      const batchId = Date.now() + "-" + crypto.randomUUID();
      const aad = ["laifos-v1", "delta", meta.vaultId, state.deviceId, batchId].join("|");
      const envelope = await encryptPayload(key, encode({publicKey: meta.sealedBoxPublicKey, changes}), aad);
      signal.throwIfAborted();
      const file = await adapter.writeFile("devices/" + state.deviceId + "/delta-" + batchId + ".enc", encode(envelope));
      ids.add(file.id);
    }
    signal.throwIfAborted();
    await storage.folder.save(checkpoint(state, merged, ids), { before, assets, after: merged.map(c => c.record) });
    return remote.length;
  }

  async compactCloudFolder(
    adapter: CloudFolderAdapter,
    options: { minDeltas?: number } = {},
  ): Promise<CompactCloudFolderResult> {
    const minDeltas = options.minDeltas ?? 12;
    const { manager, storage } = this.options;
    const signal = manager.signal;
    const key = manager.getDataKey();
    const meta = await manager.getMeta();
    const state = await storage.folder.load();
    if (!state || !meta || state.vaultId !== meta.vaultId) throw new Error("Conecta tu bóveda.");
    this.check(meta, await metadata(adapter));

    const existingSnapshots = (await adapter.listFiles("snapshots/")).filter(f => snapshotPath.test(f.path));
    const existingDeltas = (await adapter.listFiles("devices/")).filter(f => deltaPath.test(f.path));
    if (existingDeltas.length < minDeltas) return { compacted: false, removedFiles: 0 };

    const ids = new Set(state.processedFileIds);
    const remote = await pull(adapter, key, meta, ids);
    signal.throwIfAborted();
    const before = await storage.listRecords();
    const local = localChanges(before, state);
    const merged = await mergeChanges(key, [...local, ...remote]);

    const oldFiles = [...existingSnapshots, ...existingDeltas];
    const compactedFileIds = oldFiles.map(f => f.id);
    const snapshotId = Date.now() + "-" + crypto.randomUUID();
    const aad = ["laifos-v1", "snapshot", meta.vaultId, snapshotId].join("|");
    const envelope = await encryptPayload(
      key,
      encode({ publicKey: meta.sealedBoxPublicKey, compactedFileIds, changes: merged }),
      aad,
    );
    signal.throwIfAborted();
    const written = await adapter.writeFile("snapshots/snapshot-" + snapshotId + ".enc", encode(envelope));

    // Verify before delete: read back, decrypt, validate schema and change count.
    const verifiedRaw = await adapter.readFile(written.id);
    const verifiedEnvelope = aeadEnvelopeSchema.parse(decode(verifiedRaw));
    const verifiedBytes = await decryptPayload(key, verifiedEnvelope, aad);
    try {
      const verified = snapshotBatch.parse(decode(verifiedBytes));
      if (verified.publicKey !== meta.sealedBoxPublicKey || verified.changes.length !== merged.length) {
        throw new Error("No se pudo verificar el snapshot cifrado.");
      }
    } finally {
      wipeBytes(verifiedBytes);
    }

    const nextIds = new Set<string>([written.id]);
    const assets = await missingAssets(adapter, key, merged, storage);
    signal.throwIfAborted();
    await storage.folder.save(checkpoint(state, merged, nextIds), { before, assets, after: merged.map(c => c.record) });

    let removedFiles = 0;
    for (const oldFile of oldFiles) {
      await adapter.deleteFile(oldFile.id);
      removedFiles++;
    }
    return { compacted: true, snapshotId: written.id, removedFiles };
  }

  async uploadEncryptedBlob(adapter: CloudFolderAdapter, bytes: Uint8Array, id: string = crypto.randomUUID()) {
    const path = blobPath(id);
    const envelope = await encryptPayload(this.options.manager.getDataKey(), bytes, "laifos-v1|blob|" + id);
    await adapter.writeFile(path, encode(envelope));
    return id;
  }

  async downloadEncryptedBlob(adapter: CloudFolderAdapter, id: string) {
    const key = this.options.manager.getDataKey();
    const envelope = aeadEnvelopeSchema.parse(decode(await adapter.readFile(blobPath(id))));
    return decryptPayload(key, envelope, "laifos-v1|blob|" + id);
  }
}

function blobPath(id: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("Archivo inválido.");
  return "blobs/" + id + ".enc";
}
