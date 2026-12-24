import { createContext, useContext } from 'react';
import type { useVaultSync } from '../sync/useVaultSync';

export type VaultSyncValue = ReturnType<typeof useVaultSync>;

export const VaultSyncContext = createContext<VaultSyncValue | null>(null);

export function useVaultSyncState(): VaultSyncValue {
  const ctx = useContext(VaultSyncContext);
  if (!ctx) {
    throw new Error('useVaultSyncState must be used within a VaultProvider.');
  }
  return ctx;
}
