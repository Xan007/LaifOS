import { blobIds, EntityProfile } from "@laifos/entities";
import {
  decryptPayload,
  deriveMasterKey,
  deriveSubkeys,
  encryptPayload,
  fromBase64Url,
  sha256,
  toBase64Url,
  utf8Decode,
  utf8Encode,
  wipeBytes,
} from "@laifos/crypto";
import { aeadEnvelopeSchema } from "../schemas/vault.ts";
import { reconcile } from "./reconcile.ts";
import { sessionFetch } from "./session-fetch.ts";
import type { EncryptedRecord, VaultMeta } from "../schemas/vault.ts";

import type { VaultStorageAdapter } from "../storage/storage-adapter.ts";
import type { VaultManager } from "../vault/vault-session.ts";
import { SyncClient } from "./sync-client.ts";
import type { ServerSyncRecord, SyncState, SyncSummary } from "./types.ts";

export interface SyncEngineOptions {
  readonly storage: VaultStorageAdapter;
  readonly manager: VaultManager;
  readonly fetchFn?: typeof fetch;
  readonly now?: () => Date;
}

function defaultDeviceLabel(): string {
  if (typeof navigator !== "undefined") {
    const ua = navigator.userAgent;
    if (/android/i.test(ua)) return "Android";
    if (/iphone|ipad/i.test(ua)) return "iPhone";
    if (/windows/i.test(ua)) return "PC Windows";
    if (/mac/i.test(ua)) return "Mac";
  }
  return "Dispositivo";
}

function toLocalRecord(server: ServerSyncRecord): EncryptedRecord {
  return {
    id: server.id,
    entityType: server.entityType,
    version: server.version,
    updatedAt: server.updatedAt,
    deletedAt: server.deletedAt,
    envelope: server.envelope,
  };
}

export class SyncEngine {
  private readonly storage: VaultStorageAdapter;
  private readonly manager: VaultManager;
  private readonly fetchFn?: typeof fetch;
  private readonly now: () => Date;

  constructor(options: SyncEngineOptions) {
    this.storage = options.storage;
    this.manager = options.manager;
    this.fetchFn = options.fetchFn;
    this.now = options.now ?? (() => new Date());
  }

  private client(serverUrl: string): SyncClient {
    return new SyncClient({ serverUrl, fetchFn: sessionFetch(this.manager,this.storage,this.fetchFn) });
  }

  async getState(): Promise<SyncState | null> {
    return this.storage.getSyncState();
  }

  async registerCloudVault(params: {
    serverUrl: string;
    accountKey: string;
    deviceLabel?: string;
  }): Promise<SyncState> {
    const meta = await this.manager.getMeta();
    if (!meta) throw new Error("No local vault to register.");
    const authVerifier = this.manager.getAuthVerifierBase64();
    const deviceId = crypto.randomUUID();
    const deviceLabel = params.deviceLabel?.trim() || defaultDeviceLabel();

    const client = this.client(params.serverUrl);
    const res = await client.register({
      accountKey: params.accountKey,
      vaultId: meta.vaultId,
      salt: meta.salt,
      kdfParams: meta.kdfParams,
      sealedBoxPublicKey: meta.sealedBoxPublicKey,
      authVerifier,
      deviceId,
      deviceLabel,
    });

    if (res.vaultMeta.vaultId !== meta.vaultId) throw new Error("Bóveda incorrecta.");
    const state: SyncState = {
      serverUrl: params.serverUrl.replace(/\/+$/, ""),
      accountKey: res.vaultMeta.accountKey,
      deviceId,
      deviceLabel,
      sessionToken: res.token,
      sessionId: res.sessionId,
      sealedUploadToken: res.sealedUploadToken,
      lastServerSeq: 0,
      lastSyncedAt: null,
      totpEnabled: res.vaultMeta.totpEnabled,
    };
    await this.storage.putSyncState(state, this.now().toISOString());
    await this.syncNow();
    return (await this.storage.getSyncState()) ?? state;
  }

  async connectExistingCloudVault(params: {
    serverUrl: string;
    accountKey: string;
    password: string;
    totpCode?: string;
    recoveryCode?: string;
    deviceLabel?: string;
  }): Promise<SyncState> {
    const serverUrl = params.serverUrl.replace(/\/+$/, "");
    const client = this.client(serverUrl);
    const authParams = await client.getAuthParams(params.accountKey);

    const salt = fromBase64Url(authParams.salt);
    const masterKey = await deriveMasterKey(params.password, salt, authParams.kdfParams);
    let authVerifierBase64: string;
    let authVerifierHash: string;
    try {
      const subkeys = await deriveSubkeys(masterKey);
      authVerifierBase64 = toBase64Url(subkeys.authVerifier);
      authVerifierHash = toBase64Url(await sha256(subkeys.authVerifier));
      wipeBytes(subkeys.authVerifier);
    } finally {
      wipeBytes(masterKey);
    }

    const deviceId = crypto.randomUUID();
    const deviceLabel = params.deviceLabel?.trim() || defaultDeviceLabel();
    const session = await client.login({
      accountKey: params.accountKey,
      authVerifier: authVerifierBase64,
      totpCode: params.totpCode?.trim() || undefined,
      recoveryCode: params.recoveryCode?.trim() || undefined,
      deviceId,
      deviceLabel,
    });

    const local = await this.manager.getMeta();
    if (local && (local.vaultId !== session.vaultMeta.vaultId || local.authVerifierHash !== authVerifierHash))
      throw new Error("La bóveda local no coincide. No se modificaron tus datos.");
    // Only restore on fresh devices. Reconnection preserves unsent edits.
    const allPulled: ServerSyncRecord[] = [];
    let since = 0;
    let hasMore = !local;
    while (hasMore) {
      const page = await client.pull(session.token, since, 200);
      allPulled.push(...page.records);
      since = page.nextSeq;
      hasMore = page.hasMore;
    }

    const nowIso = this.now().toISOString();
    const meta: VaultMeta = {
      v: 1,
      vaultId: session.vaultMeta.vaultId,
      salt: session.vaultMeta.salt,
      kdfParams: session.vaultMeta.kdfParams,
      authVerifierHash,
      sealedBoxPublicKey: session.vaultMeta.sealedBoxPublicKey,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (!local) await this.manager.restoreFromCloudSync(meta, params.password, allPulled.map(toLocalRecord));

    const state: SyncState = {
      serverUrl,
      accountKey: session.vaultMeta.accountKey,
      deviceId,
      deviceLabel,
      sessionToken: session.token,
      sessionId: session.sessionId,
      sealedUploadToken: session.sealedUploadToken,
      lastServerSeq: since,
      lastSyncedAt: local ? null : nowIso,
      totpEnabled: session.vaultMeta.totpEnabled,
    };
    await this.storage.putSyncState(state);
    await this.fetchMissingBlobs();
    return state;
  }

  private async fetchMissingBlobs() {
    const repo = this.manager.getRepo();
    const profiles = await repo.list("entity", EntityProfile, { includeDeleted: true });
    const local = new Set(await this.storage.listBlobIds());
    for (const id of blobIds(profiles)) {
      if (local.has(id)) continue;
      const bytes = await this.downloadEncryptedBlob(id);
      try { await repo.putBlob(id, bytes); } finally { wipeBytes(bytes); }
    }
  }

  private running?: Promise<SyncSummary | null>;

  syncNow(): Promise<SyncSummary | null> {
    if (!this.running) {
      this.running = this.runSync().finally(()=>{ this.running = undefined; });
    }
    return this.running;
  }

  private async runSync() {
    const signal = this.manager.signal;
    const state = await this.storage.getSyncState();
    if (!state || !this.manager.isUnlocked()) return null;
    signal.throwIfAborted();
    const client = this.client(state.serverUrl);
    const result = await reconcile(this.storage,this.manager,client,state,this.now,signal);
    if ((result.pulled || result.conflictsResolved || result.sealedImported) && this.manager.isUnlocked()) {
      this.manager.getRepo().invalidateCache();
    }
    await this.fetchMissingBlobs();
    return result;
  }

  async uploadLocalSealedQueue(): Promise<number> {
    const state = await this.storage.getSyncState();
    const token = state?.sealedUploadToken;
    if (!state || !token) return 0;

    const queue = await this.storage.listOfflineQueue();
    if (queue.length === 0) return 0;

    const client = this.client(state.serverUrl);
    let uploaded = 0;
    for (const item of queue) {
      const ack = await client.uploadSealed(token, item);
      if (ack.id !== item.id) throw new Error("Confirmación de nota inválida.");
      await this.storage.removeOfflineRecord(item.id);
      uploaded += 1;
    }
    return uploaded;
  }

  async uploadEncryptedBlob(bytes: Uint8Array, blobId: string = crypto.randomUUID()): Promise<string> {
    const state = await this.storage.getSyncState();
    if (!state || !this.manager.isUnlocked()) {
      throw new Error("Sync must be connected and vault unlocked to upload blobs.");
    }
    const envelope = await encryptPayload(
      this.manager.getDataKey(),
      bytes,
      `laifos-v1|blob|${blobId}`,
    );
    const payload = utf8Encode(JSON.stringify(envelope));
    await this.client(state.serverUrl).putBlob(state.sessionToken, blobId, payload);
    return blobId;
  }

  async downloadEncryptedBlob(blobId: string): Promise<Uint8Array> {
    const state = await this.storage.getSyncState();
    if (!state || !this.manager.isUnlocked()) {
      throw new Error("Sync must be connected and vault unlocked to download blobs.");
    }
    const raw = await this.client(state.serverUrl).getBlob(state.sessionToken, blobId);
    const envelope = aeadEnvelopeSchema.parse(JSON.parse(utf8Decode(raw)));
    return decryptPayload(this.manager.getDataKey(), envelope, `laifos-v1|blob|${blobId}`);
  }

  async disconnect(): Promise<void> {
    const state = await this.storage.getSyncState();
    if (state) {
      try {
        await this.client(state.serverUrl).logout(state.sessionToken);
      } catch {
        // Proceed with local disconnect even if offline.
      }
    }
    await this.storage.clearSyncState();
  }
}
