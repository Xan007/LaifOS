import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ACTIVE_COOK_SESSION_ID,
  cookSessionSchema,
  type CookSession,
} from '@laifos/core';
import type { Vault } from '../types';

const COOK_POLL_INTERVAL_MS = 2_000;
const COOK_FOCUS_DEBOUNCE_MS = 150;
const COOK_PUSH_DEBOUNCE_MS = 550;

export type CookLiveSyncStatus = 'local' | 'connected' | 'syncing';

export function useCookLiveSync({
  vault,
  vaultLocked,
  enabled,
  onRemoteSession,
  onRemoteFinished,
}: {
  vault?: Vault;
  vaultLocked: boolean;
  enabled: boolean;
  onRemoteSession: (session: CookSession) => void;
  onRemoteFinished?: () => void;
}) {
  const hasRemoteSync = Boolean(vault && !vaultLocked && vault.sync.provider !== 'local');
  const [status, setStatus] = useState<CookLiveSyncStatus>(hasRemoteSync ? 'connected' : 'local');
  const [pulseCount, setPulseCount] = useState(0);

  const onRemoteRef = useRef(onRemoteSession);
  onRemoteRef.current = onRemoteSession;
  const onRemoteFinishedRef = useRef(onRemoteFinished);
  onRemoteFinishedRef.current = onRemoteFinished;

  const lastAppliedStampRef = useRef<string>('');
  const lastCheckAtRef = useRef(0);
  const writingRef = useRef(false);
  const finishedRef = useRef(false);
  const pushTimerRef = useRef<number | null>(null);
  const pendingPayloadRef = useRef<CookSession | null>(null);

  const cancelPendingPublish = useCallback(() => {
    if (pushTimerRef.current !== null) {
      window.clearTimeout(pushTimerRef.current);
      pushTimerRef.current = null;
    }
    pendingPayloadRef.current = null;
  }, []);

  const readSessionFromRepo = useCallback(async () => {
    if (!vault || vaultLocked || finishedRef.current) return;
    try {
      const repo = vault.getRepo();
      const remote = await repo.get('cook_session', cookSessionSchema, ACTIVE_COOK_SESSION_ID);
      if (!remote) return;
      const stamp = remote.updatedAt ?? '';
      if (stamp && stamp <= lastAppliedStampRef.current) return;
      if (remote.updatedBy === 'app' && lastAppliedStampRef.current) return;

      if (remote.status !== 'active') {
        if (remote.updatedBy === 'mcp' && lastAppliedStampRef.current) {
          lastAppliedStampRef.current = stamp;
          finishedRef.current = true;
          cancelPendingPublish();
          onRemoteFinishedRef.current?.();
        }
        return;
      }

      lastAppliedStampRef.current = stamp;
      setPulseCount((n) => n + 1);
      onRemoteRef.current(remote);
    } catch {
      // Ignore transient repo read errors
    }
  }, [vault, vaultLocked, cancelPendingPublish]);

  // React immediately whenever VaultContext applies any remote sync
  const repoGetter = vault?.getRepo;
  const cookRevision = vault?.agentRevision?.cook_session;
  useEffect(() => {
    if (!enabled || !vault || vaultLocked || finishedRef.current) return;
    void readSessionFromRepo();
  }, [enabled, vault, vaultLocked, repoGetter, cookRevision, readSessionFromRepo]);

  // Ultra-fast 1:1 inbound polling (2s while visible + 150ms instant pull on app-switch from Gemini Live)
  useEffect(() => {
    if (!enabled || !vault || vaultLocked || !hasRemoteSync || finishedRef.current) {
      setStatus('local');
      return;
    }
    setStatus('connected');
    let alive = true;

    const pullIfChanged = async (immediate = false) => {
      if (!alive || document.hidden || writingRef.current || finishedRef.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const now = Date.now();
      if (!immediate && now - lastCheckAtRef.current < COOK_FOCUS_DEBOUNCE_MS) return;
      if (vault.sync.rateLimitUntil && now < vault.sync.rateLimitUntil) return;
      lastCheckAtRef.current = now;

      try {
        const hasRemote = await vault.sync.checkRemoteSyncStatus();
        if (!alive || !hasRemote || writingRef.current || finishedRef.current) return;
        setStatus('syncing');
        const quiet = vault.sync.syncQuiet ?? vault.sync.syncNow;
        await quiet();
        if (alive && !finishedRef.current) {
          await readSessionFromRepo();
          setStatus('connected');
        }
      } catch {
        if (alive) setStatus('connected');
      }
    };

    const onReturnFromOtherApp = () => {
      if (!document.hidden) void pullIfChanged(true);
    };

    void pullIfChanged(true);

    const interval = window.setInterval(() => {
      void pullIfChanged(false);
    }, COOK_POLL_INTERVAL_MS);

    document.addEventListener('visibilitychange', onReturnFromOtherApp);
    window.addEventListener('focus', onReturnFromOtherApp);
    window.addEventListener('pageshow', onReturnFromOtherApp);
    window.addEventListener('online', onReturnFromOtherApp);

    return () => {
      alive = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onReturnFromOtherApp);
      window.removeEventListener('focus', onReturnFromOtherApp);
      window.removeEventListener('pageshow', onReturnFromOtherApp);
      window.removeEventListener('online', onReturnFromOtherApp);
    };
  }, [enabled, vault, vaultLocked, hasRemoteSync, readSessionFromRepo]);

  const flushLocalSession = useCallback(
    async (session: CookSession) => {
      if (!vault || vaultLocked) return;
      if (finishedRef.current && session.status === 'active') return;
      writingRef.current = true;
      try {
        const stamp = new Date().toISOString();
        const next: CookSession = {
          ...session,
          id: ACTIVE_COOK_SESSION_ID,
          updatedBy: 'app',
          updatedAt: stamp,
          deletedAt: null,
        };
        lastAppliedStampRef.current = stamp;
        const repo = vault.getRepo();
        await repo.put('cook_session', cookSessionSchema, next, { updatedAt: stamp, deletedAt: null });
        if (next.status !== 'active') {
          await vault.refreshData('cook_session').catch(() => undefined);
        }
        if (hasRemoteSync) {
          const quiet = vault.sync.syncQuiet ?? vault.sync.syncNow;
          await quiet();
        }
      } catch {
        // Best-effort live sync; local Cook Mode never blocks on network
      } finally {
        writingRef.current = false;
      }
    },
    [vault, vaultLocked, hasRemoteSync],
  );

  const schedulePublish = useCallback(
    (session: CookSession, immediate = false) => {
      if (!vault || vaultLocked) return;
      if (finishedRef.current && session.status === 'active') return;
      pendingPayloadRef.current = session;
      if (pushTimerRef.current !== null) {
        window.clearTimeout(pushTimerRef.current);
        pushTimerRef.current = null;
      }
      if (immediate) {
        const payload = pendingPayloadRef.current;
        pendingPayloadRef.current = null;
        if (payload) void flushLocalSession(payload);
        return;
      }
      pushTimerRef.current = window.setTimeout(() => {
        pushTimerRef.current = null;
        const payload = pendingPayloadRef.current;
        pendingPayloadRef.current = null;
        if (payload) void flushLocalSession(payload);
      }, COOK_PUSH_DEBOUNCE_MS);
    },
    [vault, vaultLocked, flushLocalSession],
  );

  const finishSession = useCallback(
    async (session: Omit<CookSession, 'id' | 'status' | 'timers' | 'activeStepIds'>) => {
      finishedRef.current = true;
      cancelPendingPublish();
      await flushLocalSession({
        ...session,
        id: ACTIVE_COOK_SESSION_ID,
        status: 'done',
        activeStepIds: [],
        timers: [],
      });
    },
    [cancelPendingPublish, flushLocalSession],
  );

  // Immediately flush pending active state when switching away (e.g. to Gemini Live)
  useEffect(() => {
    if (!enabled || !vault || vaultLocked) return;
    const onHide = () => {
      if (document.hidden && pendingPayloadRef.current && !finishedRef.current) {
        const payload = pendingPayloadRef.current;
        cancelPendingPublish();
        void flushLocalSession(payload);
      }
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      document.removeEventListener('visibilitychange', onHide);
      cancelPendingPublish();
    };
  }, [enabled, vault, vaultLocked, cancelPendingPublish, flushLocalSession]);

  return {
    liveStatus: status,
    syncPulse: pulseCount,
    publishSession: schedulePublish,
    finishSession,
    cancelPendingPublish,
  };
}
