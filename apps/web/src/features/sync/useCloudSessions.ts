import { useCallback, useState } from 'react';
import {
  SyncClient,
  type IndexedDbVaultAdapter,
  type SessionListItem,
  type VaultManager,
} from '@laifos/core';

export function useCloudSessions({
  storage,
  manager,
  protectedFetch,
  refreshMeta,
}: {
  storage: IndexedDbVaultAdapter;
  manager: VaultManager;
  protectedFetch: typeof fetch;
  refreshMeta: () => Promise<unknown>;
}) {
  const [sessions, setSessions] = useState<SessionListItem[]>([]);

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

  const clearSessions = useCallback(() => setSessions([]), []);

  return {
    sessions,
    clearSessions,
    loadSessions,
    revokeSession,
    setupTotp,
    verifyTotp,
    disableTotp,
  };
}
