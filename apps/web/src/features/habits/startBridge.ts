import type { HabitStartAction } from '@laifos/core';
import type { Habit } from './types';

export const QUICK_BLOCKERS = [
  'Poca energía',
  'No sé por dónde empezar',
  'Distracción / PC',
  'Vergüenza o presión',
] as const;

export const START_DURATIONS = [2, 3, 5] as const;
export type StartDuration = (typeof START_DURATIONS)[number];

export interface DefaultStartStep {
  text: string;
  source: 'experiment' | 'minimal' | 'fallback';
}

export function pickDefaultStartStep(
  habit: Pick<Habit, 'roots' | 'minimalDefinition'>,
): DefaultStartStep {
  const activeExperiments = (habit.roots ?? []).filter(
    (root) => root.kind === 'experiment' && root.status === 'active' && root.text.trim().length > 0,
  );
  const latestExperiment = activeExperiments[activeExperiments.length - 1];
  if (latestExperiment) {
    return { text: latestExperiment.text.trim(), source: 'experiment' };
  }
  const minimal = habit.minimalDefinition?.trim();
  if (minimal) {
    return { text: minimal, source: 'minimal' };
  }
  return { text: 'Solo 3 minutos para romper el hielo', source: 'fallback' };
}

export function buildLocalFallbackStart(
  habit: Pick<Habit, 'roots' | 'whyWant' | 'whyAvoid'>,
): HabitStartAction {
  const workingRoots = (habit.roots ?? []).filter(
    (root) => root.status === 'working' && root.text.trim().length > 0,
  );
  const latestWorked = workingRoots[workingRoots.length - 1];
  const anchor =
    habit.whyWant?.[0]?.trim() ||
    habit.whyAvoid?.[0]?.trim() ||
    'Hoy solo importa romper la barrera de inicio, sin exigirte de más.';

  return {
    mode: 'action',
    microStep: latestWorked
      ? latestWorked.text.trim().slice(0, 120)
      : 'Solo prepárate y haz 2 minutos sin exigirte',
    durationMinutes: latestWorked ? 3 : 2,
    anchorLine: anchor.slice(0, 110),
  };
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
