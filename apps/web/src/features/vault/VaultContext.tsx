import { initialSettings, readVaultBase } from './readVaultBase';
import { useVaultPreferences } from "./hooks/useVaultPreferences";
import { usePasskeyUnlock } from "./hooks/usePasskeyUnlock";
import {
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_USER_SETTINGS,
  IndexedDbVaultAdapter,
  VaultManager,
  type Boundary,
  type EntityType,
  type Phrase,
  type SealedImportSummary,
  type UnlockedOfflineNote,
  type UserSettings,
} from '@laifos/core';
import { useNavigationHistory } from '../../lib/navigation-history';
import { useAutoLock } from './useAutoLock';
import { useVaultSync } from '../sync/useVaultSync';
import { VaultSyncContext } from './VaultSyncContext';
import { clearVoiceKeyPool } from '../../lib/voice-engine/key-pool';
import { clearVoicePrepSession } from '../../lib/voice-engine/voice-prep-manager';
import { stopActiveVoicePlayback } from '../../lib/voice-engine/pcm-player';
import { forgetActivity, openActivity } from '../../lib/recentActivity';
import { bindVoiceCache, clearSessionAudio } from '../../lib/voice-engine/audio-cache';
import { VaultVoiceContext, useVaultVoiceConfig } from './VaultVoiceContext';
import { useVaultSessionActions } from './hooks/useVaultSessionActions';
import { applyThemeToDocument, type VaultContextValue, type VaultStatus } from './vaultContextTypes';

export type { VaultContextValue, VaultStatus } from './vaultContextTypes';

import { VaultContext } from './vaultAccess';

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
    if (status === 'unlocked') applyThemeToDocument(settings);
  }, [settings, status]);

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

  useLayoutEffect(() => {
    const manager = managerRef.current;
    if (status !== 'unlocked' || !manager?.isUnlocked()) return;
    bindVoiceCache(manager.getDataKey());
    return () => bindVoiceCache();
  }, [status]);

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
    clearVoicePrepSession();
    clearVoiceKeyPool();
    stopActiveVoicePlayback();
    bindVoiceCache();
    clearSessionAudio();
    for (const listener of beforeLockListenersRef.current) {
      try {
        void listener();
      } catch {
        // Lock must never be blocked by a listener error.
      }
    }
    forgetActivity();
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

  const [agentRevision, refresh] = useState<Record<string, number>>({});
  const refreshData = useCallback(
    async (type: string) => {
      if (managerRef.current?.isUnlocked()) {
        managerRef.current.getRepo().invalidateCache(type as EntityType);
      }
      if (['user_settings', 'phrase', 'boundary'].includes(type)) await loadUnlockedData();
      else refresh((old) => ({ ...old, [type]: (old[type] ?? 0) + 1 }));
    },
    [loadUnlockedData],
  );
  const [revision, setRevision] = useState(0);
  const onRemoteDataApplied = useCallback(async () => {
    if (managerRef.current?.isUnlocked()) {
      managerRef.current.getRepo().invalidateCache();
    }
    await loadUnlockedData();
    setRevision((value) => value + 1);
  }, [loadUnlockedData]);
  const finishOpening = useCallback(async () => {
    const repo = managerRef.current!.getRepo();
    setOpening(true);
    try {
      const manager = managerRef.current!;
      await Promise.all([loadUnlockedData(), manager.getMeta().then(meta => {
        if (meta && !repo.signal.aborted) return openActivity(manager.getDataKey(), meta.vaultId, repo.signal);
      })]);
      if (!repo.signal.aborted) setStatus('unlocked');
    } finally {
      setOpening(false);
    }
  }, [loadUnlockedData]);

  const sync = useVaultSync({
    storage: storageRef.current,
    manager: managerRef.current,
    unlocked: status === 'unlocked',
    onboarding: status === 'onboarding',
    onRestored: finishOpening,
    onRemoteDataApplied,
  });

  const sessionActions = useVaultSessionActions({
    manager: managerRef.current,
    storage: storageRef.current,
    sync,
    finishOpening,
    setOfflineNotes,
    setSealedSummary,
  });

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

  const dismissOfflineNotes = useCallback(() => setOfflineNotes([]), []);
  const dismissSealedSummary = useCallback(() => setSealedSummary(null), []);

  const value = useMemo<VaultContextValue>(
    () => ({
      status,
      opening,
      settings,
      phrases,
      boundaries,
      offlineNotes,
      sealedSummary,
      sync,
      dismissOfflineNotes,
      dismissSealedSummary,
      agentRevision,
      refreshData,
      getRepo,
      getMcpOwnerInfo,
      ...sessionActions,
      ...passkey,
      enterSealedMode,
      requestUnlock,
      lockVault,
      registerBeforeLock,
      ...preferences,
    }),
    [
      status,
      opening,
      settings,
      phrases,
      boundaries,
      offlineNotes,
      sealedSummary,
      sync,
      dismissOfflineNotes,
      dismissSealedSummary,
      agentRevision,
      refreshData,
      getRepo,
      getMcpOwnerInfo,
      sessionActions,
      passkey,
      enterSealedMode,
      requestUnlock,
      lockVault,
      registerBeforeLock,
      preferences,
    ],
  );

  const voiceConfig = useVaultVoiceConfig(status, settings, sync.syncState?.serverUrl);

  return (
    <VaultContext.Provider value={value}>
      <VaultSyncContext.Provider value={sync}>
        <VaultVoiceContext.Provider value={voiceConfig}>{children}</VaultVoiceContext.Provider>
      </VaultSyncContext.Provider>
    </VaultContext.Provider>
  );
}

export function useVault(): VaultContextValue {
  const ctx = useContext(VaultContext);
  if (!ctx) {
    throw new Error('useVault must be used within a VaultProvider.');
  }
  return ctx;
}
