import { type CSSProperties } from 'react';
import { type Plan } from './model';

export const DEFAULT_FINISH_OPACITY = 45;

export function paper(plan: Pick<Plan, 'hue' | 'tint' | 'followTheme' | 'finishOpacity'>) {
  const strength = Math.max(0, Math.min(100, plan.finishOpacity ?? DEFAULT_FINISH_OPACITY)) / 100;
  return {
    '--paper-hue': plan.followTheme ? 'var(--hue-a)' : plan.hue,
    '--paper-accent': plan.followTheme ? 'var(--hue-b)' : plan.hue,
    '--tint': plan.tint,
    '--foil-strength': strength,
  } as CSSProperties;
}
export function all(plan: Plan) {
  return plan.stages.flatMap((s) => s.steps);
}
