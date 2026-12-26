import type {
  Boundary,
  BoundaryCategory,
  EncryptedRepo,
  OfflineSealedPayload,
  Phrase,
  SealedImportSummary,
  UnlockedOfflineNote,
  UserSettings,
} from '@laifos/core';
import type { useVaultSync } from '../sync/useVaultSync';

export type VaultStatus = 'checking' | 'onboarding' | 'locked' | 'sealed' | 'unlocked';

export interface VaultContextValue {
  status: VaultStatus;
  opening: boolean;
  settings: UserSettings;
  phrases: Phrase[];
  boundaries: Boundary[];
  offlineNotes: readonly UnlockedOfflineNote[];
  sealedSummary: SealedImportSummary | null;
  sync: ReturnType<typeof useVaultSync>;
  dismissOfflineNotes: () => void;
  dismissSealedSummary: () => void;
  agentRevision: Record<string, number>;
  refreshData: (type: string) => Promise<void>;
  getRepo: () => EncryptedRepo;
  getMcpOwnerInfo: () => Promise<{ vaultId: string; authVerifierHash: string; authVerifierB64: string } | null>;
  createVault: (password: string) => Promise<void>;
  unlockVault: (password: string) => Promise<void>;
  automaticBiometrics: boolean;
  setAutomaticBiometrics: (enabled: boolean) => Promise<void>;
  passkeySupported: boolean;
  passkeyEnabled: boolean;
  enablePasskeyUnlock: () => Promise<void>;
  disablePasskeyUnlock: () => Promise<void>;
  unlockWithPasskey: () => Promise<void>;
  connectCloudVault: (params: {
    serverUrl: string;
    accountKey: string;
    password: string;
    totpCode?: string;
    recoveryCode?: string;
  }) => Promise<void>;
  enterSealedMode: () => void;
  requestUnlock: () => void;
  lockVault: () => void;
  registerBeforeLock: (listener: () => Promise<void> | void) => () => void;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  sealOfflineItem: (payload: OfflineSealedPayload) => Promise<void>;
  sealOfflineQuickNote: (text: string) => Promise<void>;
  exportBackup: () => Promise<Uint8Array>;
  importBackup: (password: string, fileBytes: Uint8Array) => Promise<void>;
  saveSettings: (patch: Partial<UserSettings>) => Promise<void>;
  addPhrase: (text: string) => Promise<void>;
  togglePhrase: (id: string) => Promise<void>;
  deletePhrase: (id: string) => Promise<void>;
  addBoundary: (category: BoundaryCategory, text: string) => Promise<void>;
  toggleBoundary: (id: string) => Promise<void>;
  updateBoundary: (id: string, text: string) => Promise<void>;
  deleteBoundary: (id: string) => Promise<void>;
  moveBoundary: (id: string, direction: -1 | 1) => Promise<void>;
}

export function applyThemeToDocument(settings: UserSettings) {
  const root = document.documentElement;
  root.classList.toggle('dark', settings.theme === 'dark');
  root.style.setProperty('--hue-a', String(settings.palette.primaryHue));
  root.style.setProperty('--hue-b', String(settings.palette.auraHue));
  root.style.setProperty('--grad-intensity', String(settings.palette.intensity / 100));
}
