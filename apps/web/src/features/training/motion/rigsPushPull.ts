import { PULL_HORIZONTAL_MOTIONS } from './rigs/pullHorizontal';
import { PULL_VERTICAL_MOTIONS } from './rigs/pullVertical';
import { PUSH_HORIZONTAL_MOTIONS } from './rigs/pushHorizontal';
import { PUSH_VERTICAL_MOTIONS } from './rigs/pushVertical';
import type { ExerciseMotionSpec } from './types';

export const PUSH_PULL_MOTIONS: Readonly<Record<string, ExerciseMotionSpec>> = {
  ...PUSH_HORIZONTAL_MOTIONS,
  ...PUSH_VERTICAL_MOTIONS,
  ...PULL_HORIZONTAL_MOTIONS,
  ...PULL_VERTICAL_MOTIONS,
};
