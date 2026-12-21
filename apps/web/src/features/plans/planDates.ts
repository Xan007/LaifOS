import { daily, describe, occurrence } from '../schedule/calendar';
import { all } from './paper';
import type { Plan } from './types';

export function planTiming(plan: Plan) {
  return plan.timing ?? (plan.daily ? { repeat: daily() } : undefined);
}

export function planLabel(plan: Plan, today: string) {
  return describe(planTiming(plan), plan.completions ?? [], today);
}

export function recordFill(before: Plan, after: Plan, today: string) {
  const timing = planTiming(after);
  if (!timing?.repeat) return after;
  const finished = all(after).every(step => step.art);
  const log = before.completions ?? [];
  if (!finished && before.counted) return { ...after, completions: log.slice(0, -1), counted: false };
  if (!finished || before.counted || !all(before).some(step => !step.art)) return after;
  return { ...after, completions: [...log, today], counted: true };
}

export function canRestart(plan: Plan, today: string) {
  const timing = planTiming(plan);
  if (!timing?.repeat) return false;
  return !plan.counted || occurrence(timing, plan.completions, today).available;
}
