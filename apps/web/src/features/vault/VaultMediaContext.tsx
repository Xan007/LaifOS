import { createContext, useContext, type ReactNode } from 'react';

export interface VaultMediaConfig {
  unsplashKey?: string;
  klipyKey?: string;
  relayMediaFetch?: typeof fetch;
  onOpenSettings?: () => void;
}

const VaultMediaContext = createContext<VaultMediaConfig | null>(null);

export function VaultMediaProvider({
  value,
  children,
}: {
  value: VaultMediaConfig;
  children: ReactNode;
}) {
  return <VaultMediaContext.Provider value={value}>{children}</VaultMediaContext.Provider>;
}

export function useVaultMedia(): VaultMediaConfig | null {
  return useContext(VaultMediaContext);
}
