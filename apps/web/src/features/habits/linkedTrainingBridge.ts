import {
  findLinkedHabitsForSession,
  resolveWorkoutLeafKind,
  sessionCivilDate,
  type WorkoutSession,
} from '@laifos/core';
import { local } from '../schedule/calendar';
import type { AutoPlantedLeafInfo, LinkedTrainingHabitBridge, TrainingStore } from '../training/types';
import { dayKey } from './dates';
import { leafFor, weeklyQuotaFor } from './leaves';
import type { Habit, RecordAction } from './types';

function toCandidate(h: Habit) {
  return {
    id: h.id,
    name: h.label,
    paused: h.paused,
    linkedTraining: h.linkedTraining,
    habit: h,
  };
}

export function buildLinkedTrainingHabitBridge(params: {
  activeHabits: readonly Habit[];
  trainingStore?: TrainingStore;
  onRecord: (id: string, date: string, action: RecordAction) => void;
}): LinkedTrainingHabitBridge | undefined {
  const { activeHabits, trainingStore, onRecord } = params;
  const preferredId = trainingStore?.settings.linkedHabitId;

  const primary =
    activeHabits.find((h) => Boolean(h.linkedTraining)) ??
    (preferredId ? activeHabits.find((h) => h.id === preferredId) : undefined);

  if (!primary) return undefined;

  const quota = weeklyQuotaFor(primary);
  const candidates = activeHabits.map(toCandidate);
  const templates = trainingStore?.templates ?? [];
  const exercises = trainingStore?.exercises ?? [];

  return {
    id: primary.id,
    label: primary.label,
    quotaLabel: quota.labelEs,
    atRisk: quota.atRisk,
    warningEs: quota.warningEs ?? undefined,
    onPlantLeaf: () => onRecord(primary.id, dayKey(), 'pos'),
    onAutoPlant: (
      session: WorkoutSession,
      options?: { gentle?: boolean },
    ): AutoPlantedLeafInfo | null => {
      const matched = findLinkedHabitsForSession(
        candidates,
        session,
        templates,
        exercises,
        preferredId,
      );
      if (!matched.length) return null;

      const date = sessionCivilDate(session);
      const dateKey = local(date).toDateString();
      const leafKind = resolveWorkoutLeafKind(session, options);
      let firstResult: AutoPlantedLeafInfo | null = null;

      for (const item of matched) {
        const existing = leafFor(item.habit.log[dateKey]);
        const alreadyHadLeaf = Boolean(existing);
        if (!alreadyHadLeaf) {
          onRecord(item.habit.id, dateKey, leafKind === 'minimal' ? 'minimal' : 'pos');
        }
        if (!firstResult) {
          const updatedHabit: Habit = alreadyHadLeaf
            ? item.habit
            : {
                ...item.habit,
                log: {
                  ...item.habit.log,
                  [dateKey]: [leafKind === 'minimal' ? 'minimal' : 'pos'],
                },
              };
          const nextQuota = weeklyQuotaFor(updatedHabit);
          firstResult = {
            habitId: item.habit.id,
            habitLabel: item.habit.label,
            leafKind: existing ?? leafKind,
            date,
            alreadyHadLeaf,
            quotaLabel: nextQuota.target !== null ? nextQuota.labelEs : undefined,
          };
        }
      }
      return firstResult;
    },
    onAdjustPlantedLeaf: (habitId, date, action) => {
      const dateKey = local(date).toDateString();
      onRecord(habitId, dateKey, action === 'undo' ? 'undo' : action === 'minimal' ? 'minimal' : 'pos');
    },
  };
}
