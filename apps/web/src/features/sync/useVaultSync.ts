import { createShoppingInbox, registerStandaloneInbox } from '../compras/inbox';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isRateLimitError,
  providerKind,
  type CompactCloudFolderResult,
  type FolderKind,
  type IndexedDbVaultAdapter,
  type RemoteFolderStats,
  type RestoreOptions,
  type SyncState,
  type VaultManager,
  sessionFetch,
  expiredMessage,
} from '@laifos/core';

import { SyncOrchestrator, type Grant } from './SyncOrchestrator';
import { SyncScheduler } from './syncScheduler';
import { useFolderAccess } from './useFolderAccess';
import { useCloudSessions } from './useCloudSessions';
import { useCloudVaultAuth } from './useCloudVaultAuth';

export type SyncStatusKind = 'local' | 'idle' | 'syncing' | 'error';

export interface UseVaultSyncOptions {
  storage: IndexedDbVaultAdapter;
  manager: VaultManager;
  unlocked: boolean;
  onboarding: boolean;
  onRestored: () => void;
  onRemoteDataApplied: () => Promise<void>;
}

export function useVaultSync({
  storage,
  manager,
  unlocked,
  onboarding,
  onRestored,
  onRemoteDataApplied,
}: UseVaultSyncOptions) {
  const engine = useMemo(() => new SyncOrchestrator(storage, manager), [storage, manager]);
  const [folder, setFolder] = useState<{ provider: FolderKind; lastSyncedAt: string | null } | null>(null);
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatusKind>('local');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [rateLimitUntil, setRateLimitUntil] = useState<number | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const pendingCountRef = useRef(0);
  pendingCountRef.current = pendingCount;

  const refreshMeta = useCallback(async () => {
    const st = await storage.getSyncState();
    const state = await storage.folder.load();
    const count = st || state ? await storage.countSyncOutbox() : 0;
    if (!manager.isUnlocked()) return;
    setFolder(state ? { provider: state.provider, lastSyncedAt: state.lastSyncedAt } : null);
    setSyncState(st);
    setPendingCount(count);
    setSyncStatus(st || state ? 'idle' : 'local');
    return st;
  }, [storage, manager]);

  const clearSessionsRef = useRef<() => void>(() => undefined);

  const protectedFetch = useMemo(
    () =>
      sessionFetch(manager, storage, fetch, () => {
        setSyncState(null);
        clearSessionsRef.current();
        setSyncStatus('error');
        setSyncError(expiredMessage);
      }),
    [manager, storage, unlocked],
  );

  const cloudSessions = useCloudSessions({ storage, manager, protectedFetch, refreshMeta });
  clearSessionsRef.current = cloudSessions.clearSessions;

  useEffect(() => {
    if (!unlocked) {
      setFolder(null);
      setSyncState(null);
      cloudSessions.clearSessions();
      setSyncStatus('local');
      setSyncError(null);
      return;
    }
    void refreshMeta().catch(() => setSyncError('No se pudo leer la sesión local.'));
  }, [refreshMeta, unlocked, cloudSessions.clearSessions]);

  const link = useCallback(
    async (grant: Grant, password?: string, options?: RestoreOptions) => {
      try {
        await engine.link(grant, password, options);
        await onRemoteDataApplied();
        if (password !== undefined) onRestored();
        setSyncError(null);
      } finally {
        await refreshMeta();
      }
    },
    [engine, onRemoteDataApplied, onRestored, refreshMeta],
  );
  const access = useFolderAccess(link, unlocked, onboarding);

  const syncNow = useCallback(async () => {
    if (!manager.isUnlocked()) return;
    try {
      if (!(await storage.getSyncState()) && !(await storage.folder.load())) return;
      setSyncStatus('syncing');
      setSyncError(null);
      const changed = await engine.syncNow();
      await refreshMeta();
      if (changed) await onRemoteDataApplied();
      setSyncStatus('idle');
      return true;
    } catch (err) {
      if (!manager.isUnlocked()) return;
      if (isRateLimitError(err)) {
        setSyncStatus('idle');
        setSyncError(null);
        throw err;
      }
      if (err instanceof Error && err.message === expiredMessage) {
        setSyncState(null);
        cloudSessions.clearSessions();
      }
      setSyncStatus('error');
      setSyncError(
        err instanceof TypeError
          ? 'No se pudo alcanzar el servidor. Revisa tu conexión.'
          : err instanceof Error
            ? err.message
            : 'No se pudo sincronizar.',
      );
    }
  }, [engine, manager, onRemoteDataApplied, refreshMeta, storage, cloudSessions.clearSessions]);

  const {
    registerCloudVault,
    connectExistingCloudVault,
    disconnectCloud,
    uploadSealedInBackground,
  } = useCloudVaultAuth({
    engine,
    refreshMeta,
    clearSessions: cloudSessions.clearSessions,
    setSyncStatus,
    setSyncError,
  });

  const countRemoteFiles = useCallback((): Promise<RemoteFolderStats | null> => {
    return engine.countRemoteFiles();
  }, [engine]);

  const compactCloudFolder = useCallback(async (): Promise<CompactCloudFolderResult> => {
    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const result = await engine.compactNow();
      await refreshMeta();
      setSyncStatus('idle');
      return result;
    } catch (err) {
      setSyncStatus('error');
      setSyncError(err instanceof Error ? err.message : 'No se pudo compactar la nube.');
      throw err;
    }
  }, [engine, refreshMeta]);

  useEffect(() => {
    if (unlocked) void syncNow();
  }, [unlocked, syncNow]);

  const provider = unlocked ? providerKind(folder, syncState) : 'local';
  const schedulerRef = useRef<SyncScheduler | null>(null);

  useEffect(() => {
    if (provider === 'local') {
      schedulerRef.current?.dispose();
      schedulerRef.current = null;
      setRateLimitUntil(null);
      return;
    }
    let active = true;
    const scheduler = new SyncScheduler({
      runSync: async () => {
        await syncNow();
      },
      onRateLimitChange: (until) => {
        if (active) setRateLimitUntil(until);
      },
    });
    schedulerRef.current = scheduler;
    const unsubscribe = storage.onOutboxChange(() => {
      void storage
        .countSyncOutbox()
        .then((count) => {
          if (active) setPendingCount(count);
        })
        .catch(() => {
          if (active) setSyncError('No se pudieron contar los cambios pendientes.');
        });
      scheduler.notifyLocalChange();
    });
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        void scheduler.triggerNow();
      } else if (document.visibilityState === 'hidden' && pendingCountRef.current > 0) {
        void scheduler.triggerNow({ force: true });
      }
    };
    const onOnline = () => void scheduler.triggerNow();
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', onOnline);
    return () => {
      active = false;
      unsubscribe();
      scheduler.dispose();
      if (schedulerRef.current === scheduler) schedulerRef.current = null;
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', onOnline);
    };
  }, [syncNow, provider, storage]);

  const syncNowManual = useCallback(async () => {
    if (schedulerRef.current) {
      await schedulerRef.current.triggerNow({ force: true });
      return true;
    }
    return syncNow();
  }, [syncNow]);

  const shoppingInbox = useMemo(
    () => createShoppingInbox(manager, storage, protectedFetch),
    [manager, storage, protectedFetch],
  );
  const registerStandalone = useCallback(
    (workerUrl: string) =>
      registerStandaloneInbox(workerUrl, manager.getBackupContext().meta.sealedBoxPublicKey),
    [manager],
  );

  return useMemo(
    () => ({
      shoppingInbox,
      registerStandaloneInbox: registerStandalone,
      provider,
      access,
      folder,
      syncState: unlocked ? syncState : null,
      signal: manager.signal,
      syncStatus,
      syncError,
      rateLimitUntil,
      pendingCount,
      sessions: unlocked ? cloudSessions.sessions : [],
      syncNow: syncNowManual,
      countRemoteFiles,
      compactCloudFolder,
      refreshMeta,
      registerCloudVault,
      connectExistingCloudVault,
      disconnectCloud,
      uploadSealedInBackground,
      loadSessions: cloudSessions.loadSessions,
      revokeSession: cloudSessions.revokeSession,
      setupTotp: cloudSessions.setupTotp,
      verifyTotp: cloudSessions.verifyTotp,
      disableTotp: cloudSessions.disableTotp,
    }),
    [
      shoppingInbox, registerStandalone, provider, access, folder, unlocked, syncState,
      manager.signal, syncStatus, syncError, rateLimitUntil, pendingCount, cloudSessions.sessions,
      syncNowManual, countRemoteFiles, compactCloudFolder, refreshMeta, registerCloudVault,
      connectExistingCloudVault, disconnectCloud, uploadSealedInBackground,
      cloudSessions.loadSessions, cloudSessions.revokeSession, cloudSessions.setupTotp,
      cloudSessions.verifyTotp, cloudSessions.disableTotp,
    ],
  );
}
