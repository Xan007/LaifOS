import {
  normalizeSupersetGroups,
  type CalisthenicsExercise,
  type TrainingSettings,
  type TrainingWikiNote,
  type WorkoutSession,
  type WorkoutTemplate,
} from '@laifos/core';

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

export function pruneExerciseFromTemplates(
  templates: readonly WorkoutTemplate[],
  exerciseId: string,
  nowIso: string,
): { nextTemplates: WorkoutTemplate[]; changed: WorkoutTemplate[] } {
  const changed: WorkoutTemplate[] = [];
  const nextTemplates = templates.map((tpl) => {
    const filtered = tpl.exercises.filter((item) => item.exerciseId !== exerciseId);
    if (filtered.length === tpl.exercises.length) return tpl;
    const updated: WorkoutTemplate = {
      ...tpl,
      exercises: normalizeSupersetGroups(filtered),
      updatedAt: nowIso,
    };
    changed.push(updated);
    return updated;
  });
  return { nextTemplates, changed };
}

export function pruneExerciseProgressionLinks(
  exercises: readonly CalisthenicsExercise[],
  exerciseId: string,
  nowIso: string,
): { nextExercises: CalisthenicsExercise[]; changed: CalisthenicsExercise[] } {
  const changed: CalisthenicsExercise[] = [];
  const nextExercises = exercises
    .filter((ex) => ex.id !== exerciseId)
    .map((ex) => {
      if (ex.easierId !== exerciseId && ex.harderId !== exerciseId) return ex;
      const updated: CalisthenicsExercise = {
        ...ex,
        easierId: ex.easierId === exerciseId ? undefined : ex.easierId,
        harderId: ex.harderId === exerciseId ? undefined : ex.harderId,
        updatedAt: nowIso,
      };
      changed.push(updated);
      return updated;
    });
  return { nextExercises, changed };
}
