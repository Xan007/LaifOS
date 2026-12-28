import { useEffect, useMemo, useState, type RefObject } from 'react';
import type { ActiveHoldState } from '../ActiveExerciseSets';

export function useWorkoutClock(restEndAtMs: number | null, autoArmed: RefObject<boolean>, holdInfo: {
  phase: 'prep' | 'hold'; startedAtMs: number; durationSec: number; pausedRemainingMs?: number;
} | null) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const holdRunning = Boolean(holdInfo && holdInfo.pausedRemainingMs === undefined);
  useEffect(() => {
    if (!restEndAtMs && !holdRunning) return;
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const now = Date.now();
      setNowMs(now);
      const delay = holdRunning && holdInfo
        ? Math.min(120, 1000 - Math.max(0, now - holdInfo.startedAtMs) % 1000)
        : nextRestTick(restEndAtMs ?? now, now);
      if (delay > 0) timer = window.setTimeout(tick, delay);
    };
    const onVisibility = () => {
      if (document.hidden) autoArmed.current = false;
      tick();
    };
    document.addEventListener('visibilitychange', onVisibility);
    tick();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [restEndAtMs, holdRunning, holdInfo]);

  const holdState: ActiveHoldState | null = useMemo(() => {
    if (!holdInfo) return null;
    const durMs = holdInfo.durationSec * 1000;
    const remMs = holdInfo.pausedRemainingMs !== undefined
      ? Math.max(0, holdInfo.pausedRemainingMs)
      : Math.max(0, durMs - Math.max(0, nowMs - holdInfo.startedAtMs));
    const elapsed = Math.max(0, durMs - remMs);
    const secCeil = Math.ceil(remMs / 1000);
    return {
      phase: holdInfo.phase,
      startedAtMs: holdInfo.startedAtMs,
      durationSec: holdInfo.durationSec,
      paused: holdInfo.pausedRemainingMs !== undefined,
      remainingMs: remMs,
      progress: durMs > 0 ? Math.min(1, elapsed / durMs) : 1,
      countdownTick: secCeil >= 1 && secCeil <= 3 ? (secCeil as 3 | 2 | 1) : null,
    };
  }, [holdInfo, nowMs]);

  return { nowMs, setNowMs, holdState };
}

export function nextRestTick(end: number, now: number) {
  const remaining = end - now;
  return remaining <= 0 ? 0 : remaining % 1000 || 1000;
}
