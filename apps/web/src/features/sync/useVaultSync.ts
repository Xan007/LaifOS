import { createShoppingInbox, registerStandaloneInbox } from '../compras/inbox';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isRateLimitError,
  providerKind,
  type RestoreOptions,
  type FolderKind,
  SyncClient,
  sessionFetch,
  expiredMessage,

  type IndexedDbVaultAdapter,
  type SessionListItem,
  type SyncState,
  type VaultManager,
} from '@laifos/core';

import { SyncOrchestrator, type Grant } from './SyncOrchestrator';
import { SyncScheduler } from './syncScheduler';
import { useFolderAccess } from './useFolderAccess';

export type SyncStatusKind = 'local' | 'idle' | 'syncing' | 'error';

export interface UseVaultSyncOptions {
  storage: IndexedDbVaultAdapter;
  manager: VaultManager;
  unlocked: boolean;
  onboarding: boolean;
  onRestored: () => void;
  onRemoteDataApplied: () => Promise<void>;
}

export function useVaultSync({ storage, manager, unlocked, onboarding, onRestored, onRemoteDataApplied }: UseVaultSyncOptions) {
  const engine = useMemo(() => new SyncOrchestrator(storage, manager), [storage, manager]);
  const [folder, setFolder] = useState<{ provider: FolderKind; lastSyncedAt: string | null } | null>(null);
  const [syncState, setSyncState] = useState<SyncState | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatusKind>('local');
  const [syncError, setSyncError] = useState<string | null>(null);
  const [rateLimitUntil, setRateLimitUntil] = useState<number | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [sessions, setSessions] = useState<SessionListItem[]>([]);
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

  useEffect(() => {
    if (!unlocked) {
      setFolder(null);
      setSyncState(null);
      setSessions([]);
      setSyncStatus('local');
      setSyncError(null);
      return;
    }
    void refreshMeta().catch(() => setSyncError('No se pudo leer la sesión local.'));
  }, [refreshMeta, unlocked]);

  const link = useCallback(async (grant: Grant, password?: string, options?: RestoreOptions) => {
    try {
      await engine.link(grant, password, options);
      await onRemoteDataApplied();
      if (password !== undefined) onRestored();
      setSyncError(null);
    } finally {
      await refreshMeta();
    }
  }, [engine, onRemoteDataApplied, onRestored, refreshMeta]);
  const access = useFolderAccess(link, unlocked, onboarding);

  const syncNow = useCallback(async () => {
    if (!manager.isUnlocked()) return;
    try {
      if (!await storage.getSyncState() && !await storage.folder.load()) return;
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
        setSessions([]);
      }
      setSyncStatus('error');
      setSyncError(err instanceof TypeError ? 'No se pudo alcanzar el servidor. Revisa tu conexión.'
        : err instanceof Error ? err.message : 'No se pudo sincronizar.');
    }
  }, [engine, manager, onRemoteDataApplied, refreshMeta]);

  const registerCloudVault = useCallback(
    async (serverUrl: string, accountKey: string, deviceLabel?: string) => {
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        await engine.cloud.registerCloudVault({ serverUrl, accountKey, deviceLabel });
        await refreshMeta();
      } catch (err) {
        const registered = await refreshMeta();
        setSyncStatus('error');
        if (registered) {
          setSyncError('Se creó tu cuenta, pero la subida quedó incompleta. Pulsa Sincronizar ahora para reintentar.');
        }
        throw err;
      }
    },
    [engine, refreshMeta],
  );

  const connectExistingCloudVault = useCallback(
    async (params: {
      serverUrl: string;
      accountKey: string;
      password: string;
      totpCode?: string;
      recoveryCode?: string;
      deviceLabel?: string;
    }) => {
      setSyncStatus('syncing');
      setSyncError(null);
      try {
        await engine.cloud.connectExistingCloudVault(params);
        await refreshMeta();
      } catch (err) {
        setSyncStatus('error');
        throw err;
      }
    },
    [engine, refreshMeta],
  );

  const disconnectCloud = useCallback(async () => {
    await engine.disconnect();
    setSyncError(null);
    setSessions([]);
    await refreshMeta();
  }, [engine, refreshMeta]);

  const uploadSealedInBackground = useCallback(async () => {
    try {
      await engine.cloud.uploadLocalSealedQueue();
    } catch {
      setSyncError('La nota sigue guardada aquí. No se pudo subir.');
    }
  }, [engine]);

  const protectedFetch = useMemo(
    () =>
      sessionFetch(manager, storage, fetch, () => {
        setSyncState(null);
        setSessions([]);
        setSyncStatus('error');
        setSyncError(expiredMessage);
      }),
    [manager, storage, unlocked],
  );

  const loadSessions = useCallback(async () => {
    const st = await storage.getSyncState();
    if (!st) return;
    const client = new SyncClient({ serverUrl: st.serverUrl, fetchFn: protectedFetch });
    const res = await client.listSessions(st.sessionToken);
    setSessions(res.sessions);
  }, [storage, protectedFetch]);

  const revokeSession = useCallback(
    async (sessionId: string) => {
      const st = await storage.getSyncState();
      if (!st) return;
      const client = new SyncClient({ serverUrl: st.serverUrl, fetchFn: protectedFetch });
      await client.revokeSession(st.sessionToken, sessionId);
      await loadSessions();
    },
    [loadSessions, storage, protectedFetch],
  );

  const setupTotp = useCallback(async () => {
    const st = await storage.getSyncState();
    if (!st) throw new Error('Sincronización no conectada.');
    const client = new SyncClient({ serverUrl: st.serverUrl, fetchFn: protectedFetch });
    return client.setupTotp(st.sessionToken);
  }, [storage, protectedFetch]);

  const verifyTotp = useCallback(
    async (secret: string, code: string) => {
      const st = await storage.getSyncState();
      if (!st) throw new Error('Sincronización no conectada.');
      const client = new SyncClient({ serverUrl: st.serverUrl, fetchFn: protectedFetch });
      const res = await client.verifyTotp(st.sessionToken, secret, code);
      await storage.putSyncState({ ...st, totpEnabled: res.enabled });
      await refreshMeta();
      return res;
    },
    [refreshMeta, storage, protectedFetch],
  );

  const disableTotp = useCallback(
    async (params: { totpCode?: string; recoveryCode?: string }) => {
      const st = await storage.getSyncState();
      if (!st) throw new Error('Sincronización no conectada.');
      const client = new SyncClient({ serverUrl: st.serverUrl, fetchFn: protectedFetch });
      const res = await client.disableTotp(st.sessionToken, {
        authVerifier: manager.getAuthVerifierBase64(),
        totpCode: params.totpCode,
        recoveryCode: params.recoveryCode,
      });
      await storage.putSyncState({ ...st, totpEnabled: res.enabled });
      await refreshMeta();
      return res;
    },
    [manager, refreshMeta, storage, protectedFetch],
  );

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
      void storage.countSyncOutbox().then(count => {
        if (active) setPendingCount(count);
      }).catch(() => { if (active) setSyncError('No se pudieron contar los cambios pendientes.'); });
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

  return {
    shoppingInbox: createShoppingInbox(manager, storage, protectedFetch),
    registerStandaloneInbox: (workerUrl: string) =>
      registerStandaloneInbox(workerUrl, manager.getBackupContext().meta.sealedBoxPublicKey),
    provider, access, folder,
    syncState: unlocked ? syncState : null,
    signal: manager.signal,
    syncStatus,
    syncError,
    rateLimitUntil,
    pendingCount,
    sessions: unlocked ? sessions : [],
    syncNow: syncNowManual,
    refreshMeta,
    registerCloudVault,
    connectExistingCloudVault,
    disconnectCloud,
    uploadSealedInBackground,
    loadSessions,
    revokeSession,
    setupTotp,
    verifyTotp,
    disableTotp,
  };
}
