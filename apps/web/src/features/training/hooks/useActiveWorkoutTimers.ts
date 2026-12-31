import { useRoutineComments, type RoutineContext } from './useRoutineComments';
import { useEffect, useRef, useState } from 'react';
import { unlockWorkoutAudio } from '../../../lib/voice-engine/pcm-player';
import { useWorkoutClock } from './useWorkoutClock';
import { useWorkoutMediaSession } from './useWorkoutMediaSession';
export { nextRestTick } from './useWorkoutClock';
import type { RestStartVoiceInfo, WorkoutVoiceCoachApi } from './useWorkoutVoiceCoach';

export function useActiveWorkoutTimers({
  coach, routine,
  currentExName,
  currentMode = 'hold',
  lastSet,
  targetRepsOrSec,
  setDurationSec,
  restSeconds,
  initialRest,
  autoStart = false,
  onHoldComplete,
}: {
  coach: WorkoutVoiceCoachApi;
  routine: RoutineContext;
  currentExName?: string;
  currentMode?: 'reps' | 'hold';
  lastSet?: boolean;
  targetRepsOrSec: number;
  setDurationSec?: number;
  restSeconds: number;
  autoStart?: boolean;
  initialRest?: { hold?: { phase: 'prep' | 'hold'; durationSec: number; pausedRemainingMs: number }; restEndAtMs: number | null; restPausedLeftMs?: number; restTotalSec: number; restHint: string | null };
  onHoldComplete: () => void;
}) {
  const workDurationSec = Math.max(5, Math.round(setDurationSec ?? targetRepsOrSec));
  const autoArmed = useRef(Boolean(initialRest?.restPausedLeftMs || initialRest?.restEndAtMs));
  const [restEndAtMs, setRestEndAtMs] = useState<number | null>(() => {
    const end = initialRest?.restEndAtMs ?? null;
    return end && end > Date.now() ? end : null;
  });
  const [restPausedLeftMs, setRestPausedLeftMs] = useState<number | null>(() => {
    const left = initialRest?.restPausedLeftMs;
    return !restEndAtMs && typeof left === 'number' && left > 0 && Number.isFinite(left) ? left : null;
  });
  const [restTotalSec, setRestTotalSec] = useState(() => initialRest?.restTotalSec ?? 0);
  const [restHint, setRestHint] = useState<string | null>(() => initialRest?.restHint ?? null);
  const [holdInfo, setHoldInfo] = useState<{
    phase: 'prep' | 'hold';
    startedAtMs: number;
    durationSec: number;
    pausedRemainingMs?: number;
  } | null>(() => initialRest?.hold ? { ...initialRest.hold, startedAtMs: Date.now() } : null);
  const { nowMs, setNowMs, holdState } = useWorkoutClock(restEndAtMs, autoArmed, holdInfo, Number(coach.prefs.countdown));
  const comments = useRoutineComments(coach, routine, holdState, restPausedLeftMs !== null);
  const firedHoldCuesRef = useRef<Set<string>>(new Set());
  const firedRestCuesRef = useRef<Set<string>>(new Set());

  const restLeftSec = restEndAtMs
    ? Math.max(0, Math.ceil((restEndAtMs - nowMs) / 1000))
    : restPausedLeftMs !== null
      ? Math.max(0, Math.ceil(restPausedLeftMs / 1000))
      : null;

  useEffect(() => {
    if (!restEndAtMs || restLeftSec === null) return;
    if (nowMs >= restEndAtMs) {
      if (autoArmed.current && autoStart && !holdInfo && !document.hidden && nowMs - restEndAtMs < 1500) {
        firedHoldCuesRef.current.clear();
        const prepSec = coach.prefs.prepSeconds;
        if (prepSec > 0) {
          if (prepSec > (Number(coach.prefs.countdown) || 0)) coach.announcePrep(currentExName, targetRepsOrSec, currentMode);
          setHoldInfo({ phase: 'prep', startedAtMs: Date.now(), durationSec: prepSec });
        } else {
          coach.announceWorkStart(currentExName, targetRepsOrSec, currentMode);
          setHoldInfo({ phase: 'hold', startedAtMs: Date.now(), durationSec: workDurationSec });
        }
      } else {
        coach.announceRestEnd(lastSet);
      }
      autoArmed.current = false;
      firedRestCuesRef.current.clear();
      setRestEndAtMs(null);
      setRestPausedLeftMs(null);
      setRestHint(null);
      return;
    }
    if (restLeftSec === 15 && restTotalSec >= 45 && !firedRestCuesRef.current.has('rest15')) {
      firedRestCuesRef.current.add('rest15');
      coach.announceTimeCheckpoint(15);
    }
    const warnAt = restTotalSec >= 10 ? 8 : 6;
    if (restLeftSec === warnAt && restTotalSec >= 8 && !firedRestCuesRef.current.has('fiveWarn')) {
      firedRestCuesRef.current.add('fiveWarn');
      coach.announceRestWarning(currentExName);
    }
    if (restLeftSec >= 1 && restLeftSec <= 5) {
      const key = `cd:${restLeftSec}`;
      if (!firedRestCuesRef.current.has(key)) {
        firedRestCuesRef.current.add(key);
        coach.announceCountdown(restLeftSec as 5 | 4 | 3 | 2 | 1);
      }
    }
    const tickKey = 'tick:' + restLeftSec;
    if (!firedRestCuesRef.current.has(tickKey)) {
      firedRestCuesRef.current.add(tickKey);
      coach.announceSecondTick(restLeftSec, restTotalSec);
    }
  }, [restEndAtMs, restLeftSec, restTotalSec, restHint, currentExName, nowMs, coach, autoStart, holdInfo]);

  const startRest = (seconds: number, hint?: string | null, voiceInfo?: RestStartVoiceInfo) => {
    if (seconds <= 0) return;
    firedRestCuesRef.current.clear();
    autoArmed.current = true;
    setRestPausedLeftMs(null);
    setRestTotalSec(seconds);
    setRestHint(hint ?? null);
    setRestEndAtMs(Date.now() + seconds * 1000);
    setNowMs(Date.now());
    coach.announceRestStart({
      restSeconds: seconds,
      nextName: voiceInfo?.nextName ?? hint ?? currentExName,
      nextTarget: voiceInfo?.nextTarget,
      nextMode: voiceInfo?.nextMode,
      isLastSet: voiceInfo?.isLastSet,
    });
  };

  const skipRest = () => {
    autoArmed.current = false;
    firedRestCuesRef.current.clear();
    coach.stop();
    setRestEndAtMs(null);
    setRestPausedLeftMs(null);
    setRestHint(null);
  };

  const toggleRestPause = () => {
    if (restEndAtMs) {
      coach.stop();
      setRestPausedLeftMs(Math.max(1000, restEndAtMs - Date.now()));
      setRestEndAtMs(null);
      return;
    }
    if (restPausedLeftMs !== null) {
      unlockWorkoutAudio();
      const now = Date.now();
      setNowMs(now);
      setRestEndAtMs(now + restPausedLeftMs);
      setRestPausedLeftMs(null);
    }
  };

  const adjustRest = (delta: number) => {
    if (restPausedLeftMs !== null) {
      setRestPausedLeftMs((prev) => (prev !== null ? Math.max(5000, prev + delta * 1000) : null));
      setRestTotalSec((t) => Math.max(15, t + delta));
      return;
    }
    setRestEndAtMs((prev) => (prev ? Math.max(Date.now() + 1000, prev + delta * 1000) : null));
    setRestTotalSec((t) => Math.max(15, t + delta));
    if (delta > 0) {
      for (const k of ['rest15', 'fiveWarn', 'cd:5', 'cd:4', 'cd:3', 'cd:2', 'cd:1']) firedRestCuesRef.current.delete(k);
    }
  };

  useEffect(() => {
    if (!holdState || !holdInfo || holdInfo.pausedRemainingMs !== undefined) return;
    const secCeil = Math.ceil(holdState.remainingMs / 1000);
    const elapsed = Math.max(0, nowMs - holdInfo.startedAtMs);
    const durMs = holdInfo.durationSec * 1000;

    if (holdState.phase === 'hold' && holdInfo.durationSec >= 55 && secCeil === 30) {
      if (!firedHoldCuesRef.current.has('hold:30')) {
        firedHoldCuesRef.current.add('hold:30');
        coach.announceTimeCheckpoint(30);
      }
    }
    if (holdState.phase === 'hold' && holdInfo.durationSec >= 25 && Math.abs(holdInfo.durationSec / 2 - 30) > 3 && secCeil > 10 && elapsed >= durMs / 2 && elapsed < durMs / 2 + 1500) {
      if (!firedHoldCuesRef.current.has('hold:half')) {
        firedHoldCuesRef.current.add('hold:half');
        coach.announceHalfway();
      }
    }
    if (!comments?.active && holdState.phase === 'hold' && holdInfo.durationSec >= 25 && secCeil > 12 && elapsed >= durMs * 0.68 && elapsed < durMs * 0.68 + 1500) {
      if (!firedHoldCuesRef.current.has('hold:cheer')) {
        firedHoldCuesRef.current.add('hold:cheer');
        coach.announceCheer();
      }
    }
    if (holdState.phase === 'hold' && holdInfo.durationSec >= 30 && secCeil === 10) {
      if (!firedHoldCuesRef.current.has('hold:ten')) {
        firedHoldCuesRef.current.add('hold:ten');
        coach.announceTenSeconds();
      }
    }
    if (secCeil >= 1 && secCeil <= 5) {
      const key = `${holdState.phase}:${secCeil}`;
      if (!firedHoldCuesRef.current.has(key)) {
        firedHoldCuesRef.current.add(key);
        coach.announceCountdown(secCeil as 5 | 4 | 3 | 2 | 1);
      }
    }
    if (secCeil >= 1) {
      const tickKey = `tick:${holdState.phase}:${secCeil}`;
      if (!firedHoldCuesRef.current.has(tickKey)) {
        firedHoldCuesRef.current.add(tickKey);
        coach.announceSecondTick(secCeil, holdInfo.durationSec);
      }
    }
    if (holdState.remainingMs <= 0) {
      if (holdState.phase === 'prep') {
        firedHoldCuesRef.current.clear();
        if (holdInfo.durationSec <= Number(coach.prefs.countdown)) coach.announceWorkStart(currentExName, targetRepsOrSec, currentMode);
        else coach.announceWorkStart();
        setHoldInfo({ phase: 'hold', startedAtMs: Date.now(), durationSec: workDurationSec });
      } else {
        setHoldInfo(null);
        // `onHoldComplete()` calls `startRest(...)` which emits the rest cue when restSeconds > 0.
        onHoldComplete();
      }
    }
  }, [holdState, holdInfo, nowMs, currentExName, lastSet, workDurationSec, restSeconds, coach, onHoldComplete]);

  const toggleHold = () => {
    unlockWorkoutAudio();
    if (restEndAtMs || restPausedLeftMs !== null) skipRest();
    if (holdInfo) {
      coach.stop();
      setHoldInfo(null);
      return;
    }
    firedHoldCuesRef.current.clear();
    const prepSec = coach.prefs.prepSeconds;
    setNowMs(Date.now());
    if (prepSec > 0) {
      if (prepSec > (Number(coach.prefs.countdown) || 0)) coach.announcePrep(currentExName, targetRepsOrSec, currentMode);
      setHoldInfo({ phase: 'prep', startedAtMs: Date.now(), durationSec: prepSec });
    } else {
      coach.announceWorkStart(currentExName, targetRepsOrSec, currentMode);
      setHoldInfo({ phase: 'hold', startedAtMs: Date.now(), durationSec: workDurationSec });
    }
  };

  const toggleHoldPause = () => {
    if (!holdInfo) return;
    const now = Date.now();
    setNowMs(now);
    if (holdInfo.pausedRemainingMs !== undefined) {
      unlockWorkoutAudio();
      const elapsedMs = Math.max(0, holdInfo.durationSec * 1000 - holdInfo.pausedRemainingMs);
      setHoldInfo({ phase: holdInfo.phase, startedAtMs: now - elapsedMs, durationSec: holdInfo.durationSec });
      return;
    }
    coach.stop();
    const remMs = Math.max(1000, holdInfo.durationSec * 1000 - Math.max(0, now - holdInfo.startedAtMs));
    setHoldInfo({ ...holdInfo, pausedRemainingMs: remMs });
  };

  const adjustHold = (delta: number) => {
    if (!holdInfo) return;
    const now = Date.now();
    setNowMs(now);
    if (holdInfo.pausedRemainingMs !== undefined) {
      const nextRem = Math.max(5000, holdInfo.pausedRemainingMs + delta * 1000);
      const nextDur = Math.max(Math.ceil(nextRem / 1000), holdInfo.durationSec + delta);
      setHoldInfo({ ...holdInfo, durationSec: nextDur, pausedRemainingMs: nextRem });
    } else {
      const elapsedSec = Math.max(0, (now - holdInfo.startedAtMs) / 1000);
      const nextDur = Math.max(Math.ceil(elapsedSec) + 5, holdInfo.durationSec + delta);
      setHoldInfo({ ...holdInfo, durationSec: nextDur });
    }
    if (delta > 0) {
      for (const k of ['hold:30', 'hold:half', 'hold:ten', 'hold:5', 'hold:4', 'hold:3', 'hold:2', 'hold:1', 'prep:5', 'prep:4', 'prep:3', 'prep:2', 'prep:1']) {
        firedHoldCuesRef.current.delete(k);
      }
    }
  };

  const restActive = Boolean(restEndAtMs || restPausedLeftMs !== null);
  useWorkoutMediaSession({
    active: restActive || Boolean(holdInfo),
    paused: restActive ? restPausedLeftMs !== null : holdInfo?.pausedRemainingMs !== undefined,
    title: restActive ? (restHint ?? currentExName ?? 'Descanso') : (currentExName ?? 'Entreno'),
    phaseLabel: restActive ? 'Descanso' : holdInfo?.phase === 'prep' ? 'Preparación' : 'Serie activa',
    onPlayPause: restActive ? toggleRestPause : toggleHoldPause,
    onSkip: restActive ? skipRest : undefined,
  });

  return {
    comments,
    restEndAtMs,
    restPausedLeftMs: restPausedLeftMs ?? undefined,
    restPaused: restPausedLeftMs !== null,
    restActive,
    restLeftSec,
    restTotalSec,
    restHint,
    holdInfo,
    holdState,
    clearHold: () => { autoArmed.current = false; setHoldInfo(null); },
    startRest,
    skipRest,
    toggleRestPause,
    adjustRest,
    toggleHold,
    toggleHoldPause,
    adjustHold,
  };
}
