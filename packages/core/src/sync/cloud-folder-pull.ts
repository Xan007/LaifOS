import { blobIds, EntityProfile } from "@laifos/entities";
import type { StoredBlob } from "../storage/storage-adapter.ts";
import { z } from "zod";
import { decryptPayload, utf8Encode, utf8Decode, wipeBytes } from "@laifos/crypto";
import { vaultMetaSchema, aeadEnvelopeSchema, type VaultMeta } from "../schemas/vault.ts";
import type { IndexedDbVaultAdapter } from "../storage/indexeddb-adapter.ts";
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
import { changeSchema, type Change } from "./folder-merge.ts";

export const metaPath = "vault-meta.json";
export const publicSchema = vaultMetaSchema.omit({ createdAt: true }).strict();
export const batch = z.object({ publicKey: z.string(), changes: changeSchema.array() });
export const snapshotBatch = z.object({
  publicKey: z.string(),
  compactedFileIds: z.array(z.string()),
  changes: changeSchema.array(),
});
export const deltaPath = /^devices\/([a-f0-9-]+)\/delta-(\d+-[a-f0-9-]+)\.enc$/;
export const snapshotPath = /^snapshots\/snapshot-(\d+-[a-f0-9-]+)\.enc$/;
export const encode = (value: unknown) => utf8Encode(JSON.stringify(value));
export const decode = (bytes: Uint8Array): unknown => JSON.parse(utf8Decode(bytes));

export type RestoreProgress =
  | { stage: "listing" | "password" | "checking" | "saving" }
  | { stage: "changes" | "assets"; done: number; total: number };

export interface RestoreOptions {
  signal?: AbortSignal;
  onProgress?: (progress: RestoreProgress) => void;
}

export function blobPath(id: string) {
  if (!/^[a-zA-Z0-9_-]+$/.test(id)) throw new Error("Archivo inválido.");
  return "blobs/" + id + ".enc";
}

export async function metadata(adapter: CloudFolderAdapter, inventory?: RemoteFileMeta[]) {
  const files = inventory ?? (await adapter.listFiles());
  const matches = files.filter((f) => f.path === metaPath);
  if (matches.length > 1 || (!matches.length && files.some((f) => deltaPath.test(f.path)))) {
    throw new Error("No se pudo identificar una única bóveda en esta carpeta.");
  }
  return matches[0] ? publicSchema.parse(decode(await adapter.readFile(matches[0].id))) : null;
}

export function initial(meta: VaultMeta, provider: FolderKind, credentials?: FolderCredentials): FolderState {
  return {
    provider,
    credentials,
    vaultId: meta.vaultId,
    deviceId: crypto.randomUUID(),
    heads: [],
    processedFileIds: [],
    lastSyncedAt: null,
  };
}

export function checkpoint(state: FolderState, changes: Change[], ids: Set<string>): FolderState {
  return {
    ...state,
    processedFileIds: [...ids],
    lastSyncedAt: new Date().toISOString(),
    heads: changes.map(({ record, ancestors }) => ({ id: record.id, iv: record.envelope.iv, ancestors })),
  };
}

export function abortableSleep(ms: number, signal?: AbortSignal): Promise<void> {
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

export async function readWithRetry<T>(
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
async function* downloads<T>(
  items: T[],
  load: (item: T) => Promise<Uint8Array>,
  options?: RestoreOptions,
) {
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

export async function pull(
  adapter: CloudFolderAdapter,
  key: CryptoKey,
  meta: VaultMeta,
  ids: Set<string>,
  inventory?: RemoteFileMeta[],
  options?: RestoreOptions,
) {
  const changes: Change[] = [];
  const files = inventory ?? (await adapter.listFiles());
  const snapshotFiles = files.filter((f) => f.path.startsWith("snapshots/"));
  const deltaFiles = files.filter((f) => f.path.startsWith("devices/"));
  const pending = (list: RemoteFileMeta[], pattern: RegExp) =>
    list.filter((file) => {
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
  const present = new Set([...snapshotFiles, ...deltaFiles].map((file) => file.id));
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
    } finally {
      wipeBytes(bytes);
    }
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
    const bytes = await decryptPayload(
      key,
      envelope,
      "laifos-v1|delta|" + meta.vaultId + "|" + match[1] + "|" + match[2],
    );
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
    } finally {
      wipeBytes(bytes);
    }
  }
  return changes;
}

export async function assetIds(key: CryptoKey, changes: Change[]) {
  const profiles = [];
  for (const { record } of changes) {
    if (record.entityType === "entity") {
      profiles.push(EntityProfile.parse(await validateRecord(key, record)));
    }
  }
  return blobIds(profiles);
}

export async function missingAssets(
  adapter: CloudFolderAdapter,
  key: CryptoKey,
  changes: Change[],
  storage?: IndexedDbVaultAdapter,
  options?: RestoreOptions,
) {
  const assets: StoredBlob[] = [];
  const missing: string[] = [];
  for (const id of await assetIds(key, changes)) {
    if (!(await storage?.getBlob(id))) missing.push(id);
  }
  const progress = () => options?.onProgress?.({ stage: "assets", done: assets.length, total: missing.length });
  if (missing.length) progress();
  for await (const { item: id, raw } of downloads(missing, (blobId) => adapter.readFile(blobPath(blobId)), options)) {
    if (raw.length > 5 * 1024 * 1024) throw new Error("Archivo demasiado grande.");
    const envelope = aeadEnvelopeSchema.parse(decode(raw));
    wipeBytes(await decryptPayload(key, envelope, "laifos-v1|blob|" + id));
    assets.push({ id, envelope });
    progress();
  }
  return assets;
}
