import {
  createOptionalStarterLibrary,
  MUSCLE_LABELS_ES,
  normalizeExerciseText,
  resolveBuiltInMotionId,
  TRAINING_EQUIPMENT_LABELS_ES,
  type CalisthenicsExercise,
} from '@laifos/core';
import {
  EXTRA_MOVEMENTS, KNOWLEDGE_META, PROGRESSION_PATHS, SKILL_LEVEL_LABELS_ES,
} from './exerciseKnowledgeBase';

export { normalizeExerciseText };
export {
  KNOWLEDGE_META, PROGRESSION_PATHS, SKILL_LEVEL_LABELS_ES,
  type ExerciseKnowledgeMeta, type ProgressionPath, type SkillLevel,
} from './exerciseKnowledgeBase';

export function matchesExercise(ex: CalisthenicsExercise, query: string) {
  const words = normalizeExerciseText(query).split(/\s+/);
  const meta = KNOWLEDGE_META[ex.id];
  const levelLabel = meta ? SKILL_LEVEL_LABELS_ES[meta.level] : '';
  const haystack = normalizeExerciseText([
    ex.name, ex.alias, levelLabel,
    TRAINING_EQUIPMENT_LABELS_ES[ex.equipment], ex.equipment === 'none' ? 'sin equipo' : '',
    ...[...ex.primaryMuscles, ...ex.secondaryMuscles].map((key) => MUSCLE_LABELS_ES[key]),
  ].join(' '));
  return words.every((word) => haystack.includes(word));
}

export function fullKnowledgeCatalog(now = new Date().toISOString()): CalisthenicsExercise[] {
  const extras = Object.entries(EXTRA_MOVEMENTS).map(([slug, movement]): CalisthenicsExercise => ({
    id: 'ex-' + slug, equipment: 'none', mode: 'reps', mediaLinks: [],
    createdAt: now, updatedAt: now, deletedAt: null, ...movement,
  }));
  const starter = createOptionalStarterLibrary(now).exercises.map((ex) => {
    if (ex.id === 'ex-diamond-pushup' && !ex.harderId) return { ...ex, harderId: 'ex-decline-pushup' };
    if (ex.id === 'ex-pike-pushup') return { ...ex, easierId: ex.easierId ?? 'ex-bench-dip', harderId: ex.harderId ?? 'ex-parallel-dip' };
    if (ex.id === 'ex-australian-row') return { ...ex, easierId: ex.easierId ?? 'ex-high-australian-row', harderId: ex.harderId ?? 'ex-elevated-australian-row' };
    if (ex.id === 'ex-assisted-pullup') return { ...ex, easierId: ex.easierId ?? 'ex-scapular-pull', harderId: 'ex-negative-pullup' };
    if (ex.id === 'ex-pullup') return { ...ex, easierId: 'ex-chinup', harderId: ex.harderId ?? 'ex-chest-to-bar' };
    if (ex.id === 'ex-squat' && !ex.harderId) return { ...ex, harderId: 'ex-reverse-lunge' };
    if (ex.id === 'ex-glute-bridge' && !ex.harderId) return { ...ex, harderId: 'ex-single-leg-bridge' };
    if (ex.id === 'ex-plank') return { ...ex, easierId: ex.easierId ?? 'ex-incline-plank', harderId: ex.harderId ?? 'ex-side-plank' };
    return ex;
  });
  return [...starter, ...extras];
}

/**
 * Resolves a saved or custom exercise to its canonical knowledge-base exercise ID
 * by exact ID, normalized name/alias, or natural Spanish/English calisthenics phrase.
 */
export function resolveKnowledgeExerciseId(
  exercise: Pick<CalisthenicsExercise, 'id' | 'name' | 'alias'>,
): string | undefined {
  return resolveBuiltInMotionId(exercise);
}

/** Finds the progression path containing a knowledge exercise ID. */
export function findProgressionPathForId(knowledgeId: string) {
  return PROGRESSION_PATHS.find((path) => path.exerciseIds.includes(knowledgeId));
}

export function discoveryLibrary(saved: readonly CalisthenicsExercise[], now = new Date().toISOString()) {
  const ownedKnowledgeIds = new Set(
    saved.map((ex) => resolveKnowledgeExerciseId(ex) ?? ex.id),
  );
  return fullKnowledgeCatalog(now).filter((ex) => !ownedKnowledgeIds.has(ex.id));
}

export function forLibrary(ex: CalisthenicsExercise, saved: readonly CalisthenicsExercise[]) {
  const ids = new Set(saved.map((item) => item.id));
  return {
    ...ex, easierId: ex.easierId && ids.has(ex.easierId) ? ex.easierId : undefined,
    harderId: ex.harderId && ids.has(ex.harderId) ? ex.harderId : undefined,
  };
}
