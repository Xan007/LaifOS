import { initialSettings, readVaultBase } from './readVaultBase';
import { useVaultPreferences } from "./hooks/useVaultPreferences";
import { usePasskeyUnlock } from "./hooks/usePasskeyUnlock";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_USER_SETTINGS,
  exportVaultBackup,
  importVaultBackup,
  IndexedDbVaultAdapter,
  VaultManager,
  type Boundary,
  type BoundaryCategory,
  type EncryptedRepo,
  type OfflineSealedPayload,
  type Phrase,
  type SealedImportSummary,
  type UnlockedOfflineNote,
  type UserSettings,
} from '@laifos/core';
import { useNavigationHistory } from '../../lib/navigation-history';
import { useAutoLock } from './useAutoLock';
import { useVaultSync } from '../sync/useVaultSync';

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
  agentRevision:Record<string,number>; refreshData:(type:string)=>Promise<void>;
  getRepo: () => EncryptedRepo;
  getMcpOwnerInfo: () => Promise<{ vaultId: string; authVerifierHash: string; authVerifierB64: string } | null>;
  createVault: (password: string) => Promise<void>;
  unlockVault: (password: string) => Promise<void>;
  passkeySupported: boolean;
  passkeyEnabled: boolean;
  enablePasskeyUnlock: () => Promise<void>;
  disablePasskeyUnlock: () => void;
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

const VaultContext = createContext<VaultContextValue | null>(null);

function applyThemeToDocument(settings: UserSettings) {
  const root = document.documentElement;
  root.classList.toggle('dark', settings.theme === 'dark');
  root.style.setProperty('--hue-a', String(settings.palette.primaryHue));
  root.style.setProperty('--hue-b', String(settings.palette.auraHue));
  root.style.setProperty('--grad-intensity', String(settings.palette.intensity / 100));
}

export function VaultProvider({ children }: { children: ReactNode }) {
  const storageRef = useRef<IndexedDbVaultAdapter | null>(null);
  const managerRef = useRef<VaultManager | null>(null);

  if (!storageRef.current) {
    storageRef.current = new IndexedDbVaultAdapter();
  }
  if (!managerRef.current) {
    managerRef.current = new VaultManager(storageRef.current);
  }

  const [opening, setOpening] = useState(false);
  const [status, setStatus] = useState<VaultStatus>('checking');
  const [settings, setSettings] = useState<UserSettings>(initialSettings);
  const [phrases, setPhrases] = useState<Phrase[]>([]);
  const [boundaries, setBoundaries] = useState<Boundary[]>([]);
  const [offlineNotes, setOfflineNotes] = useState<readonly UnlockedOfflineNote[]>([]);
  const [sealedSummary, setSealedSummary] = useState<SealedImportSummary | null>(null);

  useLayoutEffect(() => {
    applyThemeToDocument(settings);
  }, [settings]);

  useEffect(() => {
    let active = true;
    const manager = managerRef.current!;
    manager
      .hasVault()
      .then((exists) => {
        if (!active) return;
        setStatus(exists ? 'locked' : 'onboarding');
      })
      .catch(() => {
        if (!active) return;
        setStatus('locked');
      });
    return () => {
      active = false;
    };
  }, []);

  const loadUnlockedData = useCallback(async () => {
    const repo = managerRef.current!.getRepo();
    const data = await readVaultBase(repo);
    if (!data || !managerRef.current?.isUnlocked() || managerRef.current.getRepo() !== repo) return;
    setSettings(data.settings);
    setPhrases(data.phrases);
    setBoundaries(data.boundaries);
  }, []);

  const beforeLockListenersRef = useRef<Set<() => Promise<void> | void>>(new Set());
  const registerBeforeLock = useCallback((listener: () => Promise<void> | void) => {
    beforeLockListenersRef.current.add(listener);
    return () => {
      beforeLockListenersRef.current.delete(listener);
    };
  }, []);

  const navigationHistory = useNavigationHistory();
  const lockVault = useCallback(() => {
    for (const listener of beforeLockListenersRef.current) {
      try {
        void listener();
      } catch {
        // Lock must never be blocked by a listener error.
      }
    }
    managerRef.current?.lockVault();
    setSettings(DEFAULT_USER_SETTINGS);
    setPhrases([]);
    setBoundaries([]);
    setOfflineNotes([]);
    setSealedSummary(null);
    navigationHistory?.resetOnLock();
    setStatus('locked');
  }, [navigationHistory]);

  const enterSealedMode = useCallback(() => {
    setStatus('sealed');
  }, []);

  const requestUnlock = useCallback(() => {
    setStatus('locked');
  }, []);

  useAutoLock({
    enabled: status === 'unlocked',
    minutes: settings.autoLockMinutes,
    onLock: lockVault,
  });

 const [agentRevision,refresh]=useState<Record<string,number>>({})
 const refreshData=useCallback(async(type:string)=>{
 if(['user_settings','phrase','boundary'].includes(type))await loadUnlockedData()
 else refresh(old=>({...old,[type]:(old[type]??0)+1}))
 },[loadUnlockedData])
  const [revision, setRevision] = useState(0);
  const onRemoteDataApplied = useCallback(async () => {
    await loadUnlockedData();
    setRevision(value => value + 1);
  }, [loadUnlockedData]);
  const onRestored = useCallback(() => setStatus('unlocked'), []);
  const sync = useVaultSync({
    storage: storageRef.current,
    manager: managerRef.current,
    unlocked: status === 'unlocked',
    onboarding: status === 'onboarding',
    onRestored,
    onRemoteDataApplied,
  });

  const finishOpening = useCallback(async () => {
    const repo = managerRef.current!.getRepo();
    setOpening(true);
    try {
      await loadUnlockedData();
      if (!repo.signal.aborted) setStatus('unlocked');
    } finally {
      setOpening(false);
    }
  }, [loadUnlockedData]);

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
      await managerRef.current!.createVault(password);
      setOfflineNotes([]);
      await finishOpening();
    },
    [finishOpening],
  );

  const unlockVault = useCallback(
    async (password: string) => {
      const result = await managerRef.current!.unlockVault(password);
      setOfflineNotes(result.offlineNotes);
      const total =
        result.sealedSummary.journalEntries +
        result.sealedSummary.todos +
        result.sealedSummary.habitNotes;
      setSealedSummary(total > 0 ? result.sealedSummary : null);
      await finishOpening();
    },
    [finishOpening],
  );

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    await managerRef.current!.changePassword(currentPassword, newPassword);
  }, []);

  const sealOfflineItem = useCallback(async (payload: OfflineSealedPayload) => {
    await managerRef.current!.sealOfflineItem(payload);
  }, []);

  const sealOfflineQuickNote = useCallback(async (text: string) => {
    await managerRef.current!.sealOfflineQuickNote(text);
  }, []);

  const exportBackup = useCallback(async () => {
    const context = managerRef.current!.getBackupContext();
    return exportVaultBackup(context);
  }, []);

  const importBackup = useCallback(
    async (password: string, fileBytes: Uint8Array) => {
      await importVaultBackup(storageRef.current!, password, fileBytes);
      const result = await managerRef.current!.unlockVault(password);
      setOfflineNotes(result.offlineNotes);
      await finishOpening();
    },
    [finishOpening],
  );

  const preferences = useVaultPreferences(managerRef.current,settings,setSettings,phrases,setPhrases,boundaries,setBoundaries);
  const passkey = usePasskeyUnlock(managerRef.current, status, async (result) => {
    setOfflineNotes(result.offlineNotes);
    const total =
      result.sealedSummary.journalEntries +
      result.sealedSummary.todos +
      result.sealedSummary.habitNotes;
    setSealedSummary(total > 0 ? result.sealedSummary : null);
    await finishOpening();
  });

  const getRepo = useCallback(() => managerRef.current!.getRepo(), [revision]);
  const getMcpOwnerInfo = useCallback(async () => {
    const mgr = managerRef.current;
    if (!mgr || !mgr.isUnlocked()) return null;
    const meta = await mgr.getMeta();
    if (!meta) return null;
    return {
      vaultId: meta.vaultId,
      authVerifierHash: meta.authVerifierHash,
      authVerifierB64: mgr.getAuthVerifierBase64(),
    };
  }, [revision]);

  const value: VaultContextValue = {
      status,
      opening,
      settings,
      phrases,
      boundaries,
      offlineNotes,
      sealedSummary,
      sync,
      dismissOfflineNotes: () => setOfflineNotes([]),
      dismissSealedSummary: () => setSealedSummary(null),
      agentRevision,refreshData, getRepo, getMcpOwnerInfo,
      createVault,
      unlockVault,
      ...passkey,
      connectCloudVault,
      enterSealedMode,
      requestUnlock,
      lockVault,
      registerBeforeLock,
      changePassword,
      sealOfflineItem,
      sealOfflineQuickNote,
      exportBackup,
      importBackup,
      ...preferences,
  };

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error('useVault must be used within a VaultProvider.');
  }
  return ctx;
}
