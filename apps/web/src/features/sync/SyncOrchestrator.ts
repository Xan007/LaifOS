import {
  CloudFolderSyncEngine,
  DropboxFolderAdapter,
  GoogleDriveFolderAdapter,
  needsCloudFolderCompaction,
  SyncEngine, SyncClient, sessionFetch,
  type CompactCloudFolderResult,
  type FolderCredentials,
  type FolderKind,
  type IndexedDbVaultAdapter,
  type RemoteFolderStats,
  type RestoreOptions,
  type VaultManager,
} from '@laifos/core';
import { validCredentials } from './oauth';

const AUTO_COMPACT_OPTIONS = { minDeltas: 12, minBytes: 256 * 1024 } as const;

export interface Grant {
  provider: FolderKind;
  credentials: FolderCredentials;
}

function adapter(
  { provider, credentials }: Grant,
  signal?: AbortSignal,
  onUnauthorized?: () => Promise<string | null>,
) {
  return provider === 'dropbox'
    ? new DropboxFolderAdapter(credentials.accessToken, signal, onUnauthorized)
    : new GoogleDriveFolderAdapter(credentials.accessToken);
}

export class SyncOrchestrator {
  readonly cloud: SyncEngine;
  private readonly folders: CloudFolderSyncEngine;
  private running?: Promise<boolean>;

  constructor(private storage: IndexedDbVaultAdapter, private manager: VaultManager) {
    this.cloud = new SyncEngine({ storage, manager });
    this.folders = new CloudFolderSyncEngine({ storage, manager });
  }

  private async refreshForUnauthorized(
    provider: FolderKind,
    current: FolderCredentials,
    onRefreshed: (next: FolderCredentials) => Promise<void> | void,
  ): Promise<string | null> {
    if (!current.refreshToken) return null;
    try {
      const next = await validCredentials(provider, { ...current, expiresAt: 0 });
      await onRefreshed(next);
      return next.accessToken;
    } catch {
      return null;
    }
  }

  private async resolveFolderAdapter() {
    const signal = this.manager.signal;
    const state = await this.storage.folder.load();
    if (!state) return null;
    let credentials = await validCredentials(state.provider, state.credentials);
    signal.throwIfAborted();
    if (credentials !== state.credentials) await this.storage.folder.save({ ...state, credentials });
    const onUnauthorized = () =>
      this.refreshForUnauthorized(state.provider, credentials, async (next) => {
        credentials = next;
        if (!signal.aborted) {
          await this.storage.folder.save({ ...state, credentials: next });
        }
      });
    return adapter({ provider: state.provider, credentials }, signal, onUnauthorized);
  }

  async link(grant: Grant, password?: string, options?: RestoreOptions) {
    const { provider } = grant;
    let activeCredentials = await validCredentials(provider, grant.credentials);
    const onUnauthorized = () =>
      this.refreshForUnauthorized(provider, activeCredentials, (next) => {
        activeCredentials = next;
      });
    const folderAdapter = adapter(
      { provider, credentials: activeCredentials },
      options?.signal,
      onUnauthorized,
    );
    if (password !== undefined) {
      await this.folders.connectCloudFolderVault(folderAdapter, password, provider, activeCredentials, options);
    } else {
      await this.folders.registerCloudFolderVault(folderAdapter, provider, activeCredentials);
    }
  }

  syncNow() {
    return (this.running ??= this.run().finally(() => {
      this.running = undefined;
    }));
  }

  private async run() {
    const folderAdapter = await this.resolveFolderAdapter();
    if (!folderAdapter) {
      const summary = await this.cloud.syncNow();
      return Boolean(summary && (summary.pulled || summary.conflictsResolved || summary.sealedImported));
    }
    const { pulled, inventory } = await this.folders.syncNowWithResult(folderAdapter);
    if (needsCloudFolderCompaction(inventory, AUTO_COMPACT_OPTIONS)) {
      try {
        await this.folders.compactCloudFolder(folderAdapter, { ...AUTO_COMPACT_OPTIONS, inventory });
      } catch {
        // Automatic compaction is best-effort and must never turn a successful sync into an error.
      }
    }
    return pulled > 0;
  }

  async checkRemoteSyncStatus() {
    if (this.running || !this.manager.isUnlocked()) return false;
    const folder = await this.storage.folder.load();
    if (folder) {
      const known = new Set(folder.processedFileIds);
      // Probes never rotate credentials or write folder state alongside a sync.
      if (!folder.credentials || folder.credentials.expiresAt <= Date.now()) return false;
      const remote = adapter({ provider: folder.provider, credentials: folder.credentials }, this.manager.signal);
      return (await remote.listFiles()).some(file =>
        /^(devices|snapshots)\/.+\.enc$/.test(file.path) && !known.has(file.id));
    }
    const state = await this.storage.getSyncState();
    if (!state) return false;
    const client = new SyncClient({
      serverUrl: state.serverUrl, fetchFn: sessionFetch(this.manager, this.storage),
    });
    const page = await client.pull(state.sessionToken, state.lastServerSeq, 1);
    return page.nextSeq > state.lastServerSeq;
  }

  async countRemoteFiles(): Promise<RemoteFolderStats | null> {
    const folderAdapter = await this.resolveFolderAdapter();
    if (!folderAdapter) return null;
    return this.folders.countRemoteFiles(folderAdapter);
  }

  async compactNow(): Promise<CompactCloudFolderResult> {
    await this.running?.catch(() => undefined);
    const folderAdapter = await this.resolveFolderAdapter();
    if (!folderAdapter) throw new Error('Conecta tu carpeta en la nube.');
    return this.folders.compactCloudFolder(folderAdapter, { minDeltas: 1, minBytes: 0 });
  }

  async disconnect() {
    await this.running?.catch(() => undefined);
    if (await this.storage.folder.load()) await this.storage.folder.disconnect();
    else await this.cloud.disconnect();
  }
}
