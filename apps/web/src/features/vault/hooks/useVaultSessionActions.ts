import { useCallback, useMemo, type Dispatch, type SetStateAction } from 'react';
import {
  exportVaultBackup,
  importVaultBackup,
  type IndexedDbVaultAdapter,
  type OfflineSealedPayload,
  type SealedImportSummary,
  type UnlockedOfflineNote,
  type VaultManager,
} from '@laifos/core';
import type { VaultSyncValue } from '../VaultSyncContext';

export function useVaultSessionActions({
  manager,
  storage,
  sync,
  finishOpening,
  setOfflineNotes,
  setSealedSummary,
}: {
  manager: VaultManager;
  storage: IndexedDbVaultAdapter;
  sync: VaultSyncValue;
  finishOpening: () => Promise<void>;
  setOfflineNotes: Dispatch<SetStateAction<readonly UnlockedOfflineNote[]>>;
  setSealedSummary: Dispatch<SetStateAction<SealedImportSummary | null>>;
}) {
  const connectCloudVault = useCallback(
    async (params: {
      serverUrl: string;
      accountKey: string;
      password: string;
      totpCode?: string;
      recoveryCode?: string;
    }) => {
      await sync.connectExistingCloudVault(params);
      await finishOpening();
    },
    [finishOpening, sync],
  );

  const createVault = useCallback(
    async (password: string) => {
      await manager.createVault(password);
      setOfflineNotes([]);
      await finishOpening();
    },
    [finishOpening, manager, setOfflineNotes],
  );

  const unlockVault = useCallback(
    async (password: string) => {
      const result = await manager.unlockVault(password);
      setOfflineNotes(result.offlineNotes);
      const total =
        result.sealedSummary.journalEntries +
        result.sealedSummary.todos +
        result.sealedSummary.habitNotes;
      setSealedSummary(total > 0 ? result.sealedSummary : null);
      await finishOpening();
    },
    [finishOpening, manager, setOfflineNotes, setSealedSummary],
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string) => {
      await manager.changePassword(currentPassword, newPassword);
    },
    [manager],
  );

  const sealOfflineItem = useCallback(
    async (payload: OfflineSealedPayload) => {
      await manager.sealOfflineItem(payload);
    },
    [manager],
  );

  const sealOfflineQuickNote = useCallback(
    async (text: string) => {
      await manager.sealOfflineQuickNote(text);
    },
    [manager],
  );

  const exportBackup = useCallback(async () => {
    const context = manager.getBackupContext();
    return exportVaultBackup(context);
  }, [manager]);

  const importBackup = useCallback(
    async (password: string, fileBytes: Uint8Array) => {
      await importVaultBackup(storage, password, fileBytes);
      const result = await manager.unlockVault(password);
      setOfflineNotes(result.offlineNotes);
      await finishOpening();
    },
    [finishOpening, manager, storage, setOfflineNotes],
  );

  return useMemo(
    () => ({
      connectCloudVault,
      createVault,
      unlockVault,
      changePassword,
      sealOfflineItem,
      sealOfflineQuickNote,
      exportBackup,
      importBackup,
    }),
    [
      connectCloudVault,
      createVault,
      unlockVault,
      changePassword,
      sealOfflineItem,
      sealOfflineQuickNote,
      exportBackup,
      importBackup,
    ],
  );
}
