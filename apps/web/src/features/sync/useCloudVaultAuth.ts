import { useCallback } from 'react';
import type { SyncOrchestrator } from './SyncOrchestrator';
import type { SyncStatusKind } from './useVaultSync';

export function useCloudVaultAuth({
  engine,
  refreshMeta,
  clearSessions,
  setSyncStatus,
  setSyncError,
}: {
  engine: SyncOrchestrator;
  refreshMeta: () => Promise<unknown>;
  clearSessions: () => void;
  setSyncStatus: (s: SyncStatusKind) => void;
  setSyncError: (err: string | null) => void;
}) {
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
          setSyncError(
            'Se creó tu cuenta, pero la subida quedó incompleta. Pulsa Sincronizar ahora para reintentar.',
          );
        }
        throw err;
      }
    },
    [engine, refreshMeta, setSyncStatus, setSyncError],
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
    [engine, refreshMeta, setSyncStatus, setSyncError],
  );

  const disconnectCloud = useCallback(async () => {
    await engine.disconnect();
    setSyncError(null);
    clearSessions();
    await refreshMeta();
  }, [engine, refreshMeta, clearSessions, setSyncError]);

  const uploadSealedInBackground = useCallback(async () => {
    try {
      await engine.cloud.uploadLocalSealedQueue();
    } catch {
      setSyncError('La nota sigue guardada aquí. No se pudo subir.');
    }
  }, [engine, setSyncError]);

  return {
    registerCloudVault,
    connectExistingCloudVault,
    disconnectCloud,
    uploadSealedInBackground,
  };
}
