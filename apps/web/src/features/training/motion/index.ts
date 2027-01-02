import type { CalisthenicsExercise } from '@laifos/core';
import { resolveKnowledgeExerciseId } from '../discoveryCatalog';
import { LOWER_CORE_MOTIONS } from './rigsLowerCore';
import { PUSH_PULL_MOTIONS } from './rigsPushPull';
import type { ExerciseMotionSpec } from './types';

export const ALL_EXERCISE_MOTIONS: Readonly<Record<string, ExerciseMotionSpec>> = {
  ...PUSH_PULL_MOTIONS,
  ...LOWER_CORE_MOTIONS,
};

/**
 * Resolves the visual motion spec for an exercise:
 * 1. Explicit custom `motionSpec` saved on the exercise (takes priority).
 * 2. Built-in progression rig matched by ID, alias, or natural Spanish/English name.
 */
export function getExerciseMotion(
  exercise: Pick<CalisthenicsExercise, 'id' | 'name' | 'alias'> & {
    motionSpec?: CalisthenicsExercise['motionSpec'];
  },
  overrideMotionSpec?: CalisthenicsExercise['motionSpec'],
): ExerciseMotionSpec | undefined {
  const custom = overrideMotionSpec ?? exercise.motionSpec;
  if (custom) {
    return {
      ...custom,
      id: custom.id ?? exercise.id,
    };
  }
  const knowledgeId = resolveKnowledgeExerciseId(exercise);
  return knowledgeId ? ALL_EXERCISE_MOTIONS[knowledgeId] : undefined;
}

export { ExerciseMotionDemo } from './ExerciseMotionDemo';
export type { ExerciseMotionSpec, SolvedPose } from './types';
export { evaluateMotionFrame } from './kinematics';
export { motionViewBox } from './motionFrame';
