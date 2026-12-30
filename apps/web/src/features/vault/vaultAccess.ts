import { createContext, useContext } from 'react';
import type { VaultContextValue } from './vaultContextTypes';

export const VaultContext = createContext<VaultContextValue | null>(null);
export function useOptionalVault() { return useContext(VaultContext); }
