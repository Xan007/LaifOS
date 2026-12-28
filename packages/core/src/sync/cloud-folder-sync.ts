import type { StoredBlob } from "../storage/storage-adapter.ts";
import { z } from "zod";
import { encryptPayload, decryptPayload } from "@laifos/crypto";
import { vaultMetaSchema, aeadEnvelopeSchema, type VaultMeta } from "../schemas/vault.ts";
import type { IndexedDbVaultAdapter } from "../storage/indexeddb-adapter.ts";
import type { VaultManager } from "../vault/vault-session.ts";
import type { CloudFolderAdapter, FolderCredentials, FolderKind, RemoteFileMeta } from "./cloud-folder.ts";
import { localChanges, mergeChanges } from "./folder-merge.ts";
import {
  assetIds,
  blobPath,
  checkpoint,
  decode,
  deltaPath,
  encode,
  initial,
  metadata,
  metaPath,
  missingAssets,
  publicSchema,
  pull,
  snapshotPath,
  type RestoreOptions,
  type RestoreProgress,
} from "./cloud-folder-pull.ts";
import {
  needsCloudFolderCompaction,
  runCompactCloudFolder,
  type CompactCloudFolderOptions,
  type CompactCloudFolderResult,
} from "./cloud-folder-compact.ts";

export {
  needsCloudFolderCompaction,
  type CompactCloudFolderOptions,
  type CompactCloudFolderResult,
  type RestoreOptions,
  type RestoreProgress,
};

export interface CloudFolderSyncResult {
  pulled: number;
  pushed: number;
  inventory: RemoteFileMeta[];
}

export interface RemoteFolderStats {
  deltas: number;
  snapshots: number;
  blobs: number;
  syncFiles: number;
  totalBytes: number;
}

export class CloudFolderSyncEngine {
  private running?: Promise<CloudFolderSyncResult>;
  constructor(private options: { storage: IndexedDbVaultAdapter; manager: VaultManager }) {}

  async registerCloudFolderVault(
    adapter: CloudFolderAdapter,
    provider: FolderKind,
    credentials?: FolderCredentials,
  ) {
    const { storage, manager } = this.options;
    const meta = await manager.getMeta();
    if (!meta || !manager.isUnlocked() || (await storage.getSyncState())) {
      throw new Error("Revisa tu bóveda local.");
    }
    const prior = await storage.folder.load();
    if (prior && prior.provider !== provider) throw new Error("Desconecta primero la otra nube.");
    const remote = await metadata(adapter);
    if (!remote) {
      if (prior) throw new Error("No encontramos tu bóveda en esta cuenta.");
      const { createdAt: _created, ...fields } = vaultMetaSchema.parse(meta);
      await adapter.writeFile(metaPath, encode(fields), "application/json");
    } else {
      this.check(meta, remote);
    }
    const state = prior ? { ...prior, credentials } : initial(meta, provider, credentials);
    await storage.folder.save(state, { start: true, seed: !prior });
    await this.syncNow(adapter);
  }

  private check(meta: VaultMeta, remote: z.infer<typeof publicSchema> | null) {
    if (
      !remote ||
      remote.vaultId !== meta.vaultId ||
      remote.authVerifierHash !== meta.authVerifierHash ||
      remote.sealedBoxPublicKey !== meta.sealedBoxPublicKey ||
      remote.salt !== meta.salt ||
      JSON.stringify(remote.kdfParams) !== JSON.stringify(meta.kdfParams)
    ) {
      throw new Error("La carpeta no corresponde a esta bóveda. No se modificaron tus datos.");
    }
  }

  async connectCloudFolderVault(
    adapter: CloudFolderAdapter,
    password: string,
    provider: FolderKind = "dropbox",
    credentials?: FolderCredentials,
    options: RestoreOptions = {},
  ) {
    const { storage, manager } = this.options;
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
    await manager.restoreFromCloudSync(
      meta,
      password,
      async (key) => {
        const ids = new Set<string>();
        const merged = await mergeChanges(key, await pull(adapter, key, meta, ids, inventory, options));
        assets.push(...(await missingAssets(adapter, key, merged, undefined, options)));
        options.signal?.throwIfAborted();
        options.onProgress?.({ stage: "checking" });
        state = checkpoint(state, merged, ids);
        return merged.map((c) => c.record);
      },
      assets,
      () => {
        options.signal?.throwIfAborted();
        options.onProgress?.({ stage: "saving" });
      },
    );
    await storage.folder.save(state, { start: true });
  }

  syncNow(adapter: CloudFolderAdapter): Promise<number> {
    return this.syncNowWithResult(adapter).then((res) => res.pulled);
  }

  syncNowWithResult(adapter: CloudFolderAdapter): Promise<CloudFolderSyncResult> {
    return (this.running ??= this.run(adapter).finally(() => {
      this.running = undefined;
    }));
  }

  private async run(adapter: CloudFolderAdapter): Promise<CloudFolderSyncResult> {
    const { manager, storage } = this.options;
    const signal = manager.signal;
    const key = manager.getDataKey();
    const state = await storage.folder.load();
    const meta = await manager.getMeta();
    if (!state || !meta || state.vaultId !== meta.vaultId) throw new Error("Conecta tu bóveda.");

    // Single recursive listing reused across metadata validation, pull, blob uploads, and compaction check.
    const inventory = await adapter.listFiles();
    this.check(meta, await metadata(adapter, inventory));
    const ids = new Set(state.processedFileIds);
    const remote = await pull(adapter, key, meta, ids, inventory);
    signal.throwIfAborted();
    const before = await storage.listRecords();
    const pending = new Set((await storage.listSyncOutbox()).map((item) => item.recordId));
    const heads = new Map(state.heads.map((h) => [h.id, h.iv]));
    const local = localChanges(before, state);
    const changes = local.filter(
      ({ record }) => pending.has(record.id) || heads.get(record.id) !== record.envelope.iv,
    );
    const idsChanged =
      ids.size !== state.processedFileIds.length ||
      state.processedFileIds.some((id) => !ids.has(id));
    const recordsCountChanged = before.length !== state.heads.length;

    // Fast path: no remote updates, no local edits, no stale outbox/IDs — avoid IDB writes and cache churn.
    if (
      remote.length === 0 &&
      changes.length === 0 &&
      pending.size === 0 &&
      !idsChanged &&
      !recordsCountChanged &&
      state.lastSyncedAt !== null
    ) {
      return { pulled: 0, pushed: 0, inventory };
    }

    const merged = remote.length > 0 ? await mergeChanges(key, [...local, ...remote]) : local;
    const assets = remote.length > 0 ? await missingAssets(adapter, key, merged, storage) : [];
    const uploads = await assetIds(key, changes);
    if (uploads.length) {
      const paths = new Set(inventory.filter((f) => f.path.startsWith("blobs/")).map((file) => file.path));
      for (const id of uploads) {
        const path = blobPath(id);
        if (paths.has(path)) continue;
        const blob = await storage.getBlob(id);
        if (!blob) throw new Error("Falta un archivo de la entidad.");
        signal.throwIfAborted();
        await adapter.writeFile(path, encode(blob.envelope));
      }
    }
    const nextInventory = [...inventory];
    if (changes.length) {
      const batchId = Date.now() + "-" + crypto.randomUUID();
      const aad = ["laifos-v1", "delta", meta.vaultId, state.deviceId, batchId].join("|");
      const envelope = await encryptPayload(key, encode({ publicKey: meta.sealedBoxPublicKey, changes }), aad);
      signal.throwIfAborted();
      const file = await adapter.writeFile(
        "devices/" + state.deviceId + "/delta-" + batchId + ".enc",
        encode(envelope),
      );
      ids.add(file.id);
      nextInventory.push(file);
    }
    signal.throwIfAborted();
    await storage.folder.save(checkpoint(state, merged, ids), {
      before,
      assets,
      after: merged.map((c) => c.record),
    });
    if (remote.length > 0 && manager.isUnlocked()) {
      manager.getRepo().invalidateCache();
    }
    return { pulled: remote.length, pushed: changes.length, inventory: nextInventory };
  }

  async compactCloudFolder(
    adapter: CloudFolderAdapter,
    options: CompactCloudFolderOptions = {},
  ): Promise<CompactCloudFolderResult> {
    return runCompactCloudFolder(
      this.options,
      (meta, remote) => this.check(meta, remote),
      adapter,
      options,
    );
  }

  async countRemoteFiles(adapter: CloudFolderAdapter): Promise<RemoteFolderStats> {
    const inventory = await adapter.listFiles();
    let deltas = 0;
    let snapshots = 0;
    let blobs = 0;
    let totalBytes = 0;
    for (const file of inventory) {
      totalBytes += file.size;
      if (deltaPath.test(file.path)) deltas++;
      else if (snapshotPath.test(file.path)) snapshots++;
      else if (file.path.startsWith("blobs/")) blobs++;
    }
    return { deltas, snapshots, blobs, syncFiles: deltas + snapshots, totalBytes };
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
