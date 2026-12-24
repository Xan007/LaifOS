import {
  CloudFolderSyncEngine, DropboxFolderAdapter, GoogleDriveFolderAdapter, SyncEngine,
  type RestoreOptions, type FolderKind, type FolderCredentials, type IndexedDbVaultAdapter, type VaultManager,
} from '@laifos/core';
import { validCredentials } from './oauth';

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
    return this.running ??= this.run().finally(() => { this.running = undefined; });
  }

  private async run() {
    const signal = this.manager.signal;
    const state = await this.storage.folder.load();
    if (!state) {
      const summary = await this.cloud.syncNow();
      return Boolean(summary && (summary.pulled || summary.conflictsResolved || summary.sealedImported));
    }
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
    return (await this.folders.syncNow(adapter({ provider: state.provider, credentials }, signal, onUnauthorized))) > 0;
  }

  async disconnect() {
    await this.running?.catch(() => undefined);
    if (await this.storage.folder.load()) await this.storage.folder.disconnect();
    else await this.cloud.disconnect();
  }
}
