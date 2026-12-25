import type { TrainingSettings, TrainingWikiNote, WorkoutSession } from '@laifos/core';

export function defaultTrainingSettings(nowIso = new Date().toISOString()): TrainingSettings {
  return {
    id: 'training-settings',
    equipment: ['none'],
    schedulingMode: 'rotation',
    nextTemplateId: null,
    bodyModel: 'male',
    updatedAt: nowIso,
  };
}

export const sortByName = <T extends { name: string }>(arr: T[]) =>
  arr.sort((a, b) => a.name.localeCompare(b.name, 'es'));

export const sortWiki = (arr: TrainingWikiNote[]) =>
  arr.sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));

export const sortByFinishedDesc = (arr: WorkoutSession[]) =>
  arr.sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));
