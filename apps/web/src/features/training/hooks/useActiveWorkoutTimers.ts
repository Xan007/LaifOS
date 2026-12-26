import { useEffect, useMemo, useRef, useState } from 'react';
import {
  cueCountdown,
  cuePrepStart,
  cueRestStart,
  cueWorkStart,
  type WorkoutAudioMode,
} from '../../../lib/workout-audio';
import type { ActiveHoldState } from '../ActiveExerciseSets';

const PREP_SEC = 5;

export function useActiveWorkoutTimers({
  audioMode,
  currentExName,
  targetRepsOrSec,
  restSeconds,
  initialRest,
  onHoldComplete,
}: {
  audioMode: WorkoutAudioMode;
  currentExName?: string;
  targetRepsOrSec: number;
  restSeconds: number;
  initialRest?: { restEndAtMs: number | null; restTotalSec: number; restHint: string | null };
  onHoldComplete: () => void;
}) {
  const [restEndAtMs, setRestEndAtMs] = useState<number | null>(() => {
    const end = initialRest?.restEndAtMs ?? null;
    return end && end > Date.now() ? end : null;
  });
  const [restTotalSec, setRestTotalSec] = useState(() => initialRest?.restTotalSec ?? 0);
  const [restHint, setRestHint] = useState<string | null>(() => initialRest?.restHint ?? null);
  const [holdInfo, setHoldInfo] = useState<{
    phase: 'prep' | 'hold';
    startedAtMs: number;
    durationSec: number;
  } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lastCueRef = useRef('');

  useEffect(() => {
    if (!restEndAtMs && !holdInfo) return;
    let timer: number;
    const tick = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const now = Date.now();
      setNowMs(now);
      // Keep the hold ring fluid. Rest only renders whole seconds.
      const delay = restEndAtMs && !holdInfo ? nextRestTick(restEndAtMs, now) : 120;
      if (delay > 0) timer = window.setTimeout(tick, delay);
    };
    const onVisibility = () => tick();
    document.addEventListener('visibilitychange', onVisibility);
    tick();
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [restEndAtMs, holdInfo]);

  const restLeftSec = restEndAtMs ? Math.max(0, Math.ceil((restEndAtMs - nowMs) / 1000)) : null;

  useEffect(() => {
    if (restEndAtMs && nowMs >= restEndAtMs) {
      cueWorkStart(audioMode);
      setRestEndAtMs(null);
      setRestHint(null);
    }
  }, [restEndAtMs, nowMs, audioMode]);

  const startRest = (seconds: number, hint?: string | null) => {
    if (seconds <= 0) return;
    setRestTotalSec(seconds);
    setRestHint(hint ?? null);
    setRestEndAtMs(Date.now() + seconds * 1000);
    setNowMs(Date.now());
  };

  const skipRest = () => {
    setRestEndAtMs(null);
    setRestHint(null);
  };

  const adjustRest = (delta: number) => {
    setRestEndAtMs((prev) => (prev ? Math.max(Date.now(), prev + delta * 1000) : null));
    setRestTotalSec((t) => Math.max(15, t + delta));
  };

  const holdState: ActiveHoldState | null = useMemo(() => {
    if (!holdInfo) return null;
    const durMs = holdInfo.durationSec * 1000;
    const elapsed = Math.max(0, nowMs - holdInfo.startedAtMs);
    const remMs = Math.max(0, durMs - elapsed);
    const secCeil = Math.ceil(remMs / 1000);
    return {
      ...holdInfo,
      remainingMs: remMs,
      progress: durMs > 0 ? Math.min(1, elapsed / durMs) : 1,
      countdownTick: secCeil >= 1 && secCeil <= 3 ? (secCeil as 3 | 2 | 1) : null,
    };
  }, [holdInfo, nowMs]);

  useEffect(() => {
    if (!holdState) return;
    if (holdState.countdownTick) {
      const key = `${holdState.phase}:${holdState.countdownTick}`;
      if (lastCueRef.current !== key) {
        lastCueRef.current = key;
        cueCountdown(audioMode, holdState.countdownTick);
      }
    }
    if (holdState.remainingMs <= 0) {
      if (holdState.phase === 'prep') {
        lastCueRef.current = '';
        cueWorkStart(audioMode, currentExName);
        setHoldInfo({ phase: 'hold', startedAtMs: Date.now(), durationSec: targetRepsOrSec });
      } else {
        setHoldInfo(null);
        cueRestStart(audioMode);
        onHoldComplete();
      }
    }
  }, [holdState, currentExName, targetRepsOrSec, restSeconds, audioMode, onHoldComplete]);

  const toggleHold = () => {
    if (holdInfo) {
      setHoldInfo(null);
      return;
    }
    lastCueRef.current = '';
    cuePrepStart(audioMode);
    setNowMs(Date.now());
    setHoldInfo({ phase: 'prep', startedAtMs: Date.now(), durationSec: PREP_SEC });
  };

  return {
    restEndAtMs,
    restLeftSec,
    restTotalSec,
    restHint,
    holdInfo,
    holdState,
    clearHold: () => setHoldInfo(null),
    startRest,
    skipRest,
    adjustRest,
    toggleHold,
  };
}

export function nextRestTick(end: number, now: number) {
  const remaining = end - now;
  return remaining <= 0 ? 0 : remaining % 1000 || 1000;
}
