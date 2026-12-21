import {
  CloudFolderSyncEngine, DropboxFolderAdapter, GoogleDriveFolderAdapter, SyncEngine,
  type RestoreOptions, type FolderKind, type FolderCredentials, type IndexedDbVaultAdapter, type VaultManager,
} from '@laifos/core';
import { validCredentials } from './oauth';

export interface Grant {
  provider: FolderKind;
  credentials: FolderCredentials;
}

function adapter({ provider, credentials }: Grant, signal?: AbortSignal) {
  return provider === 'dropbox' ? new DropboxFolderAdapter(credentials.accessToken, signal)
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

  async link(grant: Grant, password?: string, options?: RestoreOptions) {
    const { provider, credentials } = grant;
    if (password !== undefined) {
      await this.folders.connectCloudFolderVault(adapter(grant, options?.signal), password, provider, credentials, options);
    } else {
      await this.folders.registerCloudFolderVault(adapter(grant), provider, credentials);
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
    const credentials = await validCredentials(state.provider, state.credentials);
    signal.throwIfAborted();
    if (credentials !== state.credentials) await this.storage.folder.save({ ...state, credentials });
    return (await this.folders.syncNow(adapter({ provider: state.provider, credentials }))) > 0;
  }

  async disconnect() {
    await this.running?.catch(() => undefined);
    if (await this.storage.folder.load()) await this.storage.folder.disconnect();
    else await this.cloud.disconnect();
  }
}
