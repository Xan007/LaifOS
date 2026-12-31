import { useCallback, useEffect } from 'react';
import { writeActiveWorkoutScratchpad } from '../activeWorkoutScratchpad';
import { saveDraft } from '../trainingDrafts';
import type { useActiveWorkoutState } from './useActiveWorkoutState';
import type { useActiveWorkoutTimers } from './useActiveWorkoutTimers';
import { useCheckpoints } from './useTimerCheckpoint';

export function useWorkoutCheckpoint(
  workout: ReturnType<typeof useActiveWorkoutState>, timers: ReturnType<typeof useActiveWorkoutTimers>,
  currentExName: string, persist: boolean, locked: boolean,
) {
  const { buildScratchpad, items } = workout;
  const { holdInfo, restEndAtMs, restTotalSec, restPausedLeftMs, restActive } = timers;
  const snapshot = useCallback(() => buildScratchpad('active', {
    restEndAtMs, restTotalSec, restPausedLeftMs, restHint: restActive ? currentExName : null,
  }), [buildScratchpad, restEndAtMs, restTotalSec, restPausedLeftMs, restActive, currentExName]);

  useEffect(() => {
    if (persist) writeActiveWorkoutScratchpad(snapshot());
  }, [persist, snapshot]);

  const save = useCallback(() => {
    if (!persist || locked) return;
    const draft = snapshot();
    if (restEndAtMs) {
      draft.restPausedLeftMs = Math.max(0, restEndAtMs - Date.now()) || undefined;
      draft.restEndAtMs = null;
    }
    if (holdInfo) {
      const { phase, durationSec, pausedRemainingMs, startedAtMs } = holdInfo;
      draft.hold = { phase, durationSec,
        pausedRemainingMs: pausedRemainingMs ?? Math.max(1, durationSec * 1000 - (Date.now() - startedAtMs)) };
    }
    draft.items = draft.items.map((item, index) => {
      const { loadNote, exerciseNote, note, sets } = items[index]!;
      return { ...item, loadNote, exerciseNote, note, sets };
    });
    void saveDraft(draft);
  }, [persist, locked, snapshot, restEndAtMs, holdInfo, items]);
  useCheckpoints(save, !locked && Boolean(restEndAtMs || (holdInfo && holdInfo.pausedRemainingMs === undefined)));
  return save;
}
