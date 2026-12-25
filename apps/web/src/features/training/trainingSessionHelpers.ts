import {
  isPersonalRecord,
  type CalisthenicsExercise,
  type ProgressionSuggestion,
  type TimerPresetConfig,
  type WorkoutSession,
  type WorkoutTemplate,
} from '@laifos/core';
import type { SessionPrHighlight } from './WorkoutSummaryView';

export function computeSessionPrHighlights(
  session: WorkoutSession,
  exercises: readonly CalisthenicsExercise[],
  priorSessions: readonly WorkoutSession[],
): SessionPrHighlight[] {
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const prs: SessionPrHighlight[] = [];
  for (const entry of session.entries) {
    const best = entry.sets.reduce((m, s) => (s.completed && s.repsOrSec > m ? s.repsOrSec : m), 0);
    if (best > 0 && isPersonalRecord(entry.exerciseId, best, priorSessions)) {
      const ex = exById.get(entry.exerciseId);
      prs.push({
        exerciseName: entry.exerciseName ?? ex?.name ?? 'Ejercicio',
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
