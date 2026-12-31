import { useMemo } from 'react';
import { estimateSetDurationSec, type CalisthenicsExercise } from '@laifos/core';
import { blockPrompt } from '../../../lib/voice-engine/live-comments';
import type { ActiveHoldState } from '../ActiveSetTimer';
import type { ActiveExerciseState } from './useActiveWorkoutState';
import type { WorkoutVoiceCoachApi } from './useWorkoutVoiceCoach';
import { useLiveComments } from './useLiveComments';

export interface RoutineContext {
  items: readonly ActiveExerciseState[];
  exercises: ReadonlyMap<string, CalisthenicsExercise>;
  focus: number;
  locked: boolean;
}

export function useRoutineComments(coach: WorkoutVoiceCoachApi,
  { items, exercises, focus, locked }: RoutineContext,
  hold: ActiveHoldState | null,
  restPaused: boolean,
) {
  const duration = hold?.phase === 'hold' ? hold.durationSec : undefined;
  const { plan, current } = useMemo(() => {
    if (locked) return { plan: [], current: undefined };
    const blocks = items.flatMap((item, position) => {
      const exercise = exercises.get(item.exerciseId);
      const mode = exercise?.mode ?? item.modeFallback;
      const next = item.sets.findIndex(set => !set.completed);
      return item.sets.flatMap((set, index) => set.completed ? [] : [{
        ejercicio: exercise?.name ?? item.nameFallback, modo: mode,
        serie: index + 1, total: item.sets.length, posicion: position + 1,
        segundos: position === focus && index === next && duration !== undefined ? duration
          : estimateSetDurationSec(set.repsOrSec, mode, coach.prefs.secPerRep, item.tempo),
        repeticiones: mode === 'reps' ? set.repsOrSec : undefined,
      }]);
    });
    return { plan: blocks.map(blockPrompt).filter(Boolean), current: blocks.find(block => block.posicion === focus + 1) };
  }, [items, exercises, focus, locked, duration, coach.prefs.secPerRep]);
  return useLiveComments(coach, plan, current, hold?.phase === 'hold' ? hold.remainingMs : null,
    Boolean(hold?.paused || restPaused), locked);
}
