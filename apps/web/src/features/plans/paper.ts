import { type CSSProperties } from 'react';
import { type Plan } from './model';

export function paper(plan: Pick<Plan, 'hue' | 'tint' | 'followTheme'>) {
  return {
    '--paper-hue': plan.followTheme ? 'var(--hue-a)' : plan.hue,
    '--paper-accent': plan.followTheme ? 'var(--hue-b)' : plan.hue,
    '--tint': plan.tint,
  } as CSSProperties;
}
export function all(plan: Plan) {
  return plan.stages.flatMap((s) => s.steps);
}
