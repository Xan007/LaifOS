import {
  isPersonalRecord,
  type CalisthenicsExercise,
  type ProgressionSuggestion,
  type TimerPresetConfig,
  type WorkoutKind,
  type WorkoutSession,
  type WorkoutTemplate,
} from '@laifos/core';
import type { SessionPrHighlight } from './WorkoutSummaryView';

export const WARMUP_KEY = 'laifos.training.warmup-checked';
export const readWarmupChecked = () => {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(WARMUP_KEY) === '1';
  } catch {
    return false;
  }
};

export function buildQuickExercise(name: string, kind?: WorkoutKind): CalisthenicsExercise {
  const now = new Date().toISOString();
  const isMob = kind === 'mobility';
  return {
    id: crypto.randomUUID(),
    name,
    pattern: isMob ? 'mobility' : 'other',
    mode: isMob ? 'hold' : 'reps',
    equipment: 'none',
    primaryMuscles: [],
    secondaryMuscles: [],
    mediaLinks: [],
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
}

export function computeSessionPrHighlights(
  session: WorkoutSession,
  exercises: readonly CalisthenicsExercise[],
  priorSessions: readonly WorkoutSession[],
): SessionPrHighlight[] {
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const prs: SessionPrHighlight[] = [];
  const bestByExercise = new Map<string, { best: number; name?: string }>();
  for (const entry of session.entries) {
    const best = entry.sets.reduce((m, s) => (s.completed && s.repsOrSec > m ? s.repsOrSec : m), 0);
    if (best > (bestByExercise.get(entry.exerciseId)?.best ?? 0)) {
      bestByExercise.set(entry.exerciseId, { best, name: entry.exerciseName });
    }
  }
  for (const [exerciseId, { best, name }] of bestByExercise) {
    if (isPersonalRecord(exerciseId, best, priorSessions)) {
      const ex = exById.get(exerciseId);
      prs.push({
        exerciseName: name ?? ex?.name ?? 'Ejercicio',
        value: best,
        isHold: ex?.mode === 'hold',
      });
    }
  }
  return prs;
}

export function applyProgressionToTemplate(
  template: WorkoutTemplate,
  suggestion: ProgressionSuggestion,
): WorkoutTemplate {
  return {
    ...template,
    exercises: template.exercises.map((item) => {
      if (item.exerciseId !== suggestion.exerciseId) return item;
      if (suggestion.kind === 'upgrade_variant' && suggestion.suggestedExerciseId) {
        return { ...item, exerciseId: suggestion.suggestedExerciseId };
      }
      if (suggestion.kind === 'add_tempo' && suggestion.suggestedTempo) {
        return { ...item, tempo: suggestion.suggestedTempo };
      }
      if (suggestion.kind === 'increase_target' && suggestion.suggestedTargetRepsOrSec) {
        return { ...item, targetRepsOrSec: suggestion.suggestedTargetRepsOrSec };
      }
      return item;
    }),
  };
}

export function buildTimerCompletionSession(params: {
  title: string;
  templateId?: string;
  config: TimerPresetConfig;
  variant: 'timer' | 'mobility';
  startedAt: string;
  finishedAt: string;
  roundsDone: number;
}): WorkoutSession {
  const isMob = params.variant === 'mobility';
  const exIds = params.config.roundExerciseIds.filter(Boolean);
  const durs = params.config.roundDurationsSec;
  const fallbackDur = Math.max(1, params.config.workSeconds || params.config.amrapMinutes * 60);
  const entries = exIds.map((exerciseId, idx) => ({
    exerciseId,
    sets: Array.from({ length: isMob ? 1 : Math.max(1, params.roundsDone) }, () => ({
      repsOrSec: Math.max(1, durs?.[idx] ?? fallbackDur),
      completed: true,
      effort: 'good' as const,
    })),
  }));
  return {
    id: crypto.randomUUID(),
    templateId: params.templateId,
    templateName: params.title,
    kind: isMob ? 'mobility' : 'strength',
    startedAt: params.startedAt,
    finishedAt: params.finishedAt,
    entries,
    updatedAt: params.finishedAt,
    deletedAt: null,
  };
}

export function nextPendingExercise(
  items: readonly { sets: readonly { completed: boolean }[] }[],
  current: number,
): number {
  for (let offset = 0; offset < items.length; offset++) {
    const index = (current + offset) % items.length;
    if (items[index]?.sets.some(set => !set.completed)) return index;
  }
  return -1;
}
