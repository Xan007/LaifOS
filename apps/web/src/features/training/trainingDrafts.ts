import { createTimerState, type TimerState } from '@laifos/core';
import { recent, remember } from '../../lib/recentActivity';
import type { ActiveTimerSession } from './TrainingFocusSurface';
import {
  clearActiveWorkoutScratchpad, readActiveWorkoutScratchpad, type ActiveWorkoutScratchpad,
} from './activeWorkoutScratchpad';

export type TimerDraft = Omit<ActiveTimerSession, 'restored' | 'startedAt'> & {
  startedAt: string;
  clock: Omit<TimerState, 'timeline' | 'config'>;
};
export type TrainingDraft = TimerDraft | ActiveWorkoutScratchpad;

export function savedDrafts(): TrainingDraft[] {
  const drafts = [...(recent('training') ?? [])];
  const legacy = recent('timer');
  if (legacy && !drafts.some(d => d.startedAt === legacy.startedAt)) drafts.push({ ...legacy, variant: 'timer' });
  return drafts;
}

export function listDrafts() {
  const drafts = savedDrafts();
  const scratch = readActiveWorkoutScratchpad();
  if (scratch) {
    const index = drafts.findIndex(d => d.startedAt === scratch.startedAt);
    const previous = drafts[index];
    if (scratch.status === 'pending_save') {
      if (index >= 0) drafts.splice(index, 1);
    } else if (!previous) {
      if (!scratch.vaultBound) drafts.unshift(scratch);
    } else if ('items' in previous && scratch.updatedAt > previous.updatedAt) {
      // A locked session can update sets but never receives private notes.
      drafts[index] = { ...scratch, items: scratch.items.map((item, i) => {
        const prior = previous.items[i];
        return prior?.exerciseId === item.exerciseId ? { ...prior, ...item } : item;
      }) };
    }
  }
  return drafts;
}

export function saveDraft(draft: TrainingDraft) {
  return remember('training', [draft, ...savedDrafts().filter(d => d.startedAt !== draft.startedAt)]);
}

export function removeDraft(startedAt: string) {
  if (readActiveWorkoutScratchpad()?.startedAt === startedAt) clearActiveWorkoutScratchpad();
  const drafts = savedDrafts().filter(d => d.startedAt !== startedAt);
  if (recent('timer')?.startedAt === startedAt) void remember('timer');
  void remember('training', drafts.length ? drafts : undefined);
}

export function restoreTimer({ clock, ...timer }: TimerDraft): ActiveTimerSession {
  return { ...timer, restored: { ...createTimerState(timer.config), ...clock } };
}
