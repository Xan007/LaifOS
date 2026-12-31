import { useEffect, useRef } from 'react';
import type { TimerSnapshot, TimerState } from '@laifos/core';
import type { WorkoutVoiceCoachApi } from './useWorkoutVoiceCoach';

export function useTimerCues(state: TimerState, snap: TimerSnapshot, coach: WorkoutVoiceCoachApi, live = false) {
  const firedCuesRef = useRef(new Set<string>());
  useEffect(() => () => firedCuesRef.current.clear(), []);
  useEffect(() => {
    if (snap.status !== 'running') return;
    const fireOnce = (key: string, fn: () => void) => {
      if (firedCuesRef.current.has(key)) return;
      firedCuesRef.current.add(key);
      fn();
    };
    const { kind, label, durationSec } = snap.currentPhase;
    const isRest = kind === 'rest' || kind === 'cycle_rest';
    const isWork = kind === 'work' || kind === 'amrap';
    const secCeil = durationSec > 0 ? Math.ceil(snap.remainingMs / 1000) : 0;

    const counting = snap.countdownTick5 && snap.countdownTick5 <= Number(coach.prefs.countdown);
    if (!counting && snap.elapsedMs < 900) {
      fireOnce(`phase:${snap.phaseIndex}`, () => {
        const prev = state.timeline[snap.phaseIndex - 1];
        const introduced = prev?.kind === 'prep' && prev.durationSec > (Number(coach.prefs.countdown) || 0);
        if (kind === 'prep') coach.announcePrep(snap.nextPhase?.label ?? label, snap.nextPhase?.durationSec);
        else if (isRest) coach.announceRestStart({ restSeconds: durationSec, nextName: snap.nextPhase?.label, nextTarget: snap.nextPhase?.durationSec, nextMode: 'hold' });
        else if (isWork) coach.announceWorkStart(introduced ? undefined : label, introduced ? undefined : durationSec);
      });
    }
    if (isWork && durationSec >= 55 && secCeil === 30) fireOnce(`cp30:${snap.phaseIndex}`, () => coach.announceTimeCheckpoint(30));
    if (snap.halfwayReached && Math.abs(durationSec / 2 - 30) > 3) fireOnce(`half:${snap.phaseIndex}`, () => coach.announceHalfway());
    if (!live && isWork && durationSec >= 25 && secCeil > 12 && snap.progress >= 0.68 && snap.progress < 0.78) {
      fireOnce(`cheer:${snap.phaseIndex}`, () => coach.announceCheer());
    }
    if (snap.tenSecWarn || snap.emomTenSecWarn) fireOnce(`ten:${snap.phaseIndex}`, () => coach.announceTenSeconds());
    if (isRest && durationSec >= 45 && secCeil === 15) fireOnce(`rcp15:${snap.phaseIndex}`, () => coach.announceTimeCheckpoint(15));
    const warnAt = durationSec >= 10 ? 8 : 6;
    if (isRest && durationSec >= 8 && secCeil === warnAt) fireOnce('next:' + snap.phaseIndex, () => coach.announceRestWarning(snap.nextPhase?.label));
    if (counting) {
      fireOnce(`tick:${snap.phaseIndex}:${snap.countdownTick5}`, () => coach.announceCountdown(snap.countdownTick5!));
    }
    if (secCeil >= 1 && (isWork || isRest || kind === 'prep')) fireOnce(`sec:${snap.phaseIndex}:${secCeil}`, () => coach.announceSecondTick(secCeil, durationSec));
  }, [snap, coach, state.timeline, live]);
  return firedCuesRef;
}
