import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LIVE_WORKOUT_ID, LIVE_EDITS_ID, liveWorkoutSchema, mergeLiveFrame, pendingLiveEdit,
  type LiveFrame, type LiveRestCommand, type LiveWorkout, type WorkoutExecutionStyle,
} from '@laifos/core';
import { useOptionalVault } from '../../vault/vaultAccess';
import type { VaultContextValue } from '../../vault/vaultContextTypes';
import type { ActiveExerciseState } from './useActiveWorkoutState';

export async function closeLiveWorkout(vault: VaultContextValue, startedAt: string) {
  const repo = vault.getRepo();
  const state = await repo.get('training_live', liveWorkoutSchema, LIVE_WORKOUT_ID);
  if (state?.startedAt !== startedAt || !state.frame) return;
  const updatedAt = new Date().toISOString();
  await repo.put('training_live', liveWorkoutSchema, {
    ...state, frame: null, revision: crypto.randomUUID(), updatedAt,
  }, { updatedAt });
  await (vault.sync.syncQuiet ?? vault.sync.syncNow)();
}

export function useWorkoutLive({
  enabled,
  startedAt,
  templateName,
  executionStyle,
  items,
  focus,
  rest,
  apply,
  onRestCommand,
}: {
  enabled: boolean;
  startedAt: string;
  templateName: string;
  executionStyle: WorkoutExecutionStyle;
  items: ActiveExerciseState[];
  focus: number;
  rest: { remainingSeconds: number; totalSeconds: number; paused: boolean } | null;
  apply: (frame: LiveFrame) => void;
  onRestCommand?: (command: LiveRestCommand) => void;
}) {
  const context = useOptionalVault();
  const vault = enabled && context?.status === 'unlocked' && context.sync.provider !== 'local' ? context : null;
  const liveRevision = context?.agentRevision?.training_live;
  const structuralFrame = useMemo<LiveFrame>(() => ({
    templateName,
    executionStyle,
    focus,
    items: items.map(item => ({
      exerciseId: item.exerciseId, name: item.nameFallback, mode: item.modeFallback,
      restSeconds: item.restSeconds,
      ...(item.effort ? { effort: item.effort } : {}),
      sets: item.sets.map(({ completed, repsOrSec }) => ({ completed, repsOrSec })),
    })),
  }), [templateName, executionStyle, items, focus]);
  const restKey = rest ? `${rest.paused ? 'p' : 'r'}:${rest.totalSeconds}` : 'none';
  const latest = useRef({ structuralFrame, rest, vault, apply, onRestCommand });
  latest.current = { structuralFrame, rest, vault, apply, onRestCommand };
  const finished = useRef(false);
  const busy = useRef<Promise<void> | null>(null);
  const queued = useRef<{ poll: boolean } | null>(null);
  const handledIds = useRef<Set<string>>(new Set());
  const publish = useRef<() => void>(() => {});
  const pullLocal = useRef<() => void>(() => {});
  const [notice, setNotice] = useState('');
  const active = !!vault;

  useEffect(() => {
    if (!active) return;
    let alive = true;
    let lastSent = '';
    const buildSnapshot = (base: LiveFrame): LiveFrame => {
      const r = latest.current.rest;
      return {
        ...base,
        rest: r ? { remainingSeconds: Math.max(0, Math.round(r.remainingSeconds)), totalSeconds: Math.max(0, Math.round(r.totalSeconds)), paused: r.paused } : null,
      };
    };
    const stripVolatile = (f: LiveFrame) => {
      const { rest: _r, restCommand: _rc, coachMessage: _cm, ...stable } = f;
      return JSON.stringify(stable);
    };
    const run = async (poll: boolean) => {
      const v = latest.current.vault;
      if (!v || finished.current || !alive) return;
      const { sync } = v;
      const quiet = sync.syncQuiet ?? sync.syncNow;
      const online = navigator.onLine && !(sync.rateLimitUntil && Date.now() < sync.rateLimitUntil);
      if (poll && online && await sync.checkRemoteSyncStatus()) await quiet();
      if (!alive || finished.current || !latest.current.vault) return;
      const repo = v.getRepo();
      const [state, edit] = await Promise.all([
        repo.get('training_live', liveWorkoutSchema, LIVE_WORKOUT_ID),
        repo.get('training_live', liveWorkoutSchema, LIVE_EDITS_ID),
      ]);
      if (!alive || finished.current || !latest.current.vault) return;
      if (state && state.startedAt > startedAt) return;
      const current = state?.startedAt === startedAt ? state : null;
      const pending = current && pendingLiveEdit(current, edit);
      let snapshot = latest.current.structuralFrame;
      if (pending) {
        snapshot = mergeLiveFrame(snapshot, pending.base, pending.frame);
        const cmd = snapshot.restCommand;
        const msg = snapshot.coachMessage;
        const cleanSnapshot: LiveFrame = { ...snapshot, restCommand: undefined, coachMessage: undefined };
        latest.current.apply(cleanSnapshot);
        if (cmd && !handledIds.current.has(cmd.id)) {
          handledIds.current.add(cmd.id);
          latest.current.onRestCommand?.(cmd);
        }
        if (msg && !handledIds.current.has(msg.id)) {
          handledIds.current.add(msg.id);
          setNotice(msg.text);
        } else {
          setNotice(stripVolatile(cleanSnapshot) === stripVolatile(pending.frame)
            ? 'Cambio recibido' : 'Se conservan tus cambios locales');
        }
        snapshot = cleanSnapshot;
      }
      const serialized = stripVolatile(snapshot) + '|' + (latest.current.rest ? `${latest.current.rest.paused}:${latest.current.rest.totalSeconds}` : 'none');
      if (!pending && (serialized === lastSent || (!online && current && current.frame && stripVolatile(current.frame) === stripVolatile(snapshot)))) return;
      const updatedAt = new Date().toISOString();
      const record: LiveWorkout = {
        id: LIVE_WORKOUT_ID, startedAt, updatedAt, frame: buildSnapshot(snapshot),
        revision: crypto.randomUUID(), acknowledged: pending?.revision ?? current?.acknowledged,
      };
      await repo.put('training_live', liveWorkoutSchema, record, { updatedAt });
      if (online && alive && !finished.current) {
        await quiet();
        lastSent = serialized;
      }
    };
    const schedule = (poll = true) => {
      if (!alive || finished.current) return;
      if (poll && document.hidden) return;
      if (busy.current) {
        queued.current = { poll: Boolean(queued.current?.poll || poll) };
        return;
      }
      busy.current = run(poll).catch(() => {
        if (alive) setNotice('Sin conexión en vivo. Seguimos en local.');
      }).finally(() => {
        busy.current = null;
        const next = queued.current;
        queued.current = null;
        if (next && alive && !finished.current) schedule(next.poll && !document.hidden);
      });
    };
    publish.current = () => schedule(false);
    pullLocal.current = () => schedule(false);
    const resume = () => schedule(!document.hidden);
    schedule();
    const interval = window.setInterval(() => schedule(), 2000);
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('focus', resume);
    window.addEventListener('online', resume);
    return () => {
      alive = false;
      queued.current = null;
      publish.current = () => {};
      pullLocal.current = () => {};
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('focus', resume);
      window.removeEventListener('online', resume);
    };
  }, [active, startedAt]);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => publish.current(), 400);
    return () => window.clearTimeout(timer);
  }, [structuralFrame, restKey, active]);

  useEffect(() => {
    if (!active || liveRevision === undefined) return;
    pullLocal.current();
  }, [active, liveRevision]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(''), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const finish = useCallback(() => {
    finished.current = true;
    queued.current = null;
    const v = latest.current.vault;
    if (v) void Promise.resolve(busy.current).then(() => closeLiveWorkout(v, startedAt)).catch(() => undefined);
  }, [startedAt]);
  return { finish, notice };
}
