import { createContext } from 'react';
import type { WorkoutSession } from '@laifos/core';
import type { Habit, RecordAction } from './habits';
import { leafFor } from './leaves';

export const TrainingTree = createContext<{
  habit: Habit;
  record: (action: RecordAction, date?: string) => void;
} | undefined>(undefined);

export function recordTrainingLeaf(habit: Habit, session: WorkoutSession, record: (action: RecordAction, date: string) => void) {
  const date = new Date(session.finishedAt).toDateString();
  if (leafFor(habit.log[date])) return;
  const completed = session.entries.filter(entry => entry.sets.some(set => set.completed && set.repsOrSec > 0));
  if (session.entries.length && !completed.length) return;
  const note = completed.map(entry => entry.exerciseName).filter(Boolean).join(', ');
  record({ leaf: 'full', note: (note || session.templateName).slice(0, 240) }, date);
}
