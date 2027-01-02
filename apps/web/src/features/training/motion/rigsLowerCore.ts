import { CORE_MOTIONS } from './rigs/core';
import { LEGS_POSTERIOR_MOTIONS } from './rigs/legs';
import type { ExerciseMotionSpec } from './types';

export const LOWER_CORE_MOTIONS: Readonly<Record<string, ExerciseMotionSpec>> = {
  ...LEGS_POSTERIOR_MOTIONS,
  ...CORE_MOTIONS,
};
