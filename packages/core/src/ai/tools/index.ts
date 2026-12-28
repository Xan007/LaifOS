import { anchorTools } from './domains/anchor-tools.ts';
import { habitTools } from './domains/habits-tools.ts';
import { journalTools } from './domains/journal-tools.ts';
import { thoughtTools } from './domains/thought-tools.ts';
import {shoppingTools} from './domains/shopping-tools.ts'
import { planTools } from './domains/plans-tools.ts';
import { entityTools } from './domains/entities-tools.ts';
import { systemTools } from './domains/system-tools.ts';
import { trainingTools } from './domains/training-tools.ts';
import { uiTools } from './domains/ui-tools.ts';
export const LaifOSActionRegistry = [
  ...uiTools,
  ...anchorTools,
  ...habitTools,
  ...trainingTools,
  ...journalTools,
  ...thoughtTools,
  ...planTools,...shoppingTools,
  ...entityTools,
  ...systemTools,
];
export * from './types.ts';
export * from './drawing.ts';
export { safeSettings } from './domains/system-tools.ts';
export { journalContent } from './domains/journal-tools.ts';
