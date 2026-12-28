import { decryptPayload, encryptPayload, wipeBytes } from "@laifos/crypto";
import { aeadEnvelopeSchema, type VaultMeta } from "../schemas/vault.ts";
import type { IndexedDbVaultAdapter } from "../storage/indexeddb-adapter.ts";
import type { VaultManager } from "../vault/vault-session.ts";
import {
  computeRateLimitBackoffMs,
  isRateLimitError,
  isTransientCloudError,
  type CloudFolderAdapter,
  type RemoteFileMeta,
} from "./cloud-folder.ts";
import { localChanges, mergeChanges } from "./folder-merge.ts";
import {
  abortableSleep,
  checkpoint,
  decode,
  deltaPath,
  encode,
  metadata,
  missingAssets,
  pull,
  snapshotBatch,
  snapshotPath,
} from "./cloud-folder-pull.ts";

export interface CompactCloudFolderResult {
  compacted: boolean;
  snapshotId?: string;
  removedFiles: number;
  remainingSyncFiles?: number;
}

export interface CompactCloudFolderOptions {
  minDeltas?: number;
  minBytes?: number;
  keepPreviousSnapshot?: boolean;
  inventory?: RemoteFileMeta[];
}

export function needsCloudFolderCompaction(
  inventory: readonly RemoteFileMeta[],
  options: Pick<CompactCloudFolderOptions, "minDeltas" | "minBytes" | "keepPreviousSnapshot"> = {},
): boolean {
  const minDeltas = options.minDeltas ?? 12;
  const minBytes = options.minBytes ?? 256 * 1024;
  const keepPreviousSnapshot = options.keepPreviousSnapshot ?? true;
  const snapshotCount = inventory.filter((f) => snapshotPath.test(f.path)).length;
  const existingDeltas = inventory.filter((f) => deltaPath.test(f.path));
  const totalDeltaBytes = existingDeltas.reduce((sum, f) => sum + f.size, 0);
  return (
    existingDeltas.length >= minDeltas ||
    (existingDeltas.length > 0 && totalDeltaBytes >= minBytes) ||
    snapshotCount > (keepPreviousSnapshot ? 2 : 1)
  );
}

function snapshotTimestamp(file: RemoteFileMeta): number {
  const match = snapshotPath.exec(file.path);
  if (match) {
    const ts = Number(match[1]!.split("-")[0]);
    if (Number.isFinite(ts)) return ts;
  }
  const parsed = Date.parse(file.modifiedAt);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function deleteWithRetry(
  adapter: CloudFolderAdapter,
  id: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const maxRetries = 4;
  for (let attempt = 0; ; attempt++) {
    signal?.throwIfAborted();
    try {
      await adapter.deleteFile(id);
      return true;
    } catch (err) {
      if (signal?.aborted) throw err;
      if (!isTransientCloudError(err) || attempt >= maxRetries) return false;
      const delayMs = isRateLimitError(err)
        ? Math.min(computeRateLimitBackoffMs(attempt, err.retryAfterSeconds), 15_000)
        : Math.min(1_000 * 2 ** attempt, 10_000);
      await abortableSleep(delayMs, signal);
    }
  }
}

async function purgeOldFiles(
  adapter: CloudFolderAdapter,
  files: RemoteFileMeta[],
  signal?: AbortSignal,
): Promise<number> {
  if (!files.length) return 0;
  if (adapter.deleteFiles) {
    try {
      await adapter.deleteFiles(files.map((f) => f.id));
      return files.length;
    } catch (err) {
      if (signal?.aborted) throw err;
      // Fall back to sequential rate-limit-aware delete; any leftover file is harmless
      // because its ID is already recorded in compactedFileIds and will be retried next time.
    }
  }
  let removed = 0;
  for (const file of files) {
    if (await deleteWithRetry(adapter, file.id, signal)) {
      removed++;
    }
  }
  return removed;
}

export async function runCompactCloudFolder(
  deps: { storage: IndexedDbVaultAdapter; manager: VaultManager },
  checkMeta: (meta: VaultMeta, remote: Awaited<ReturnType<typeof metadata>>) => void,
  adapter: CloudFolderAdapter,
  options: CompactCloudFolderOptions = {},
): Promise<CompactCloudFolderResult> {
  const minDeltas = options.minDeltas ?? 12;
  const minBytes = options.minBytes ?? 256 * 1024;
  const keepPreviousSnapshot = options.keepPreviousSnapshot ?? true;
  const { manager, storage } = deps;
  const signal = manager.signal;
  const key = manager.getDataKey();
  const meta = await manager.getMeta();
  const state = await storage.folder.load();
  if (!state || !meta || state.vaultId !== meta.vaultId) throw new Error("Conecta tu bóveda.");

  const inventory = options.inventory ?? (await adapter.listFiles());
  checkMeta(meta, await metadata(adapter, inventory));

  const existingSnapshots = inventory
    .filter((f) => snapshotPath.test(f.path))
    .sort((a, b) => snapshotTimestamp(b) - snapshotTimestamp(a));
  const existingDeltas = inventory.filter((f) => deltaPath.test(f.path));
  const totalDeltaBytes = existingDeltas.reduce((sum, f) => sum + f.size, 0);

  const needsByDeltas = existingDeltas.length >= minDeltas;
  const needsByBytes = existingDeltas.length > 0 && totalDeltaBytes >= minBytes;
  const needsBySnapshots = existingSnapshots.length > (keepPreviousSnapshot ? 2 : 1);

  if (!needsByDeltas && !needsByBytes && !needsBySnapshots) {
    return {
      compacted: false,
      removedFiles: 0,
      remainingSyncFiles: existingSnapshots.length + existingDeltas.length,
    };
  }

  const ids = new Set(state.processedFileIds);
  const remote = await pull(adapter, key, meta, ids, inventory);
  signal.throwIfAborted();
  const before = await storage.listRecords();
  const local = localChanges(before, state);
  const merged = await mergeChanges(key, [...local, ...remote]);

  const keptSnapshot = keepPreviousSnapshot
    ? existingSnapshots.find((s) => ids.has(s.id))
    : undefined;
  const filesToDelete = [
    ...existingSnapshots.filter((s) => s.id !== keptSnapshot?.id),
    ...existingDeltas,
  ];
  const compactedFileIds = [...existingSnapshots, ...existingDeltas].map((f) => f.id);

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
  try {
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
  } catch (err) {
    // Best-effort cleanup of the unverified snapshot; old deltas remain untouched.
    await adapter.deleteFile(written.id).catch(() => undefined);
    throw err;
  }

  const nextIds = new Set<string>([written.id]);
  if (keptSnapshot) nextIds.add(keptSnapshot.id);
  const assets = await missingAssets(adapter, key, merged, storage);
  signal.throwIfAborted();
  await storage.folder.save(checkpoint(state, merged, nextIds), {
    before,
    assets,
    after: merged.map((c) => c.record),
  });
  if (manager.isUnlocked()) {
    manager.getRepo().invalidateCache();
  }

  const removedFiles = await purgeOldFiles(adapter, filesToDelete, signal);
  const remainingSyncFiles = 1 + (keptSnapshot ? 1 : 0) + (filesToDelete.length - removedFiles);
  return { compacted: true, snapshotId: written.id, removedFiles, remainingSyncFiles };
}
