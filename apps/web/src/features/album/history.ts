import { journalDate, type TodoItem } from '@laifos/core';

import type { Plan } from '../plans/types';
import { all } from '../plans/paper';

export function isFinished(plan: Plan) {
  const steps = all(plan);
  return steps.length > 0 && steps.every((step) => !!step.art);
}

export function papers(items: TodoItem[]) {
  return items
    .filter((item) => !item.deletedAt)
    .flatMap((item) => {
      const days = item.completions?.length
        ? item.completions
        : item.done && item.completedAt
          ? [journalDate(item.completedAt)]
          : [];
      return days.map((day, i) => ({
        id: item.id + ':' + i,
        day,
        time: item.completionTimes?.[i] ?? (i === days.length - 1 ? item.completedAt ?? '' : ''),
        text: item.text,
        note: item.note,
      }));
    })
    .sort((a, b) => b.day.localeCompare(a.day) || b.time.localeCompare(a.time) || a.id.localeCompare(b.id));
}

export function shortDay(day: string) {
  return new Date(day + 'T12:00').toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });
}

export const capacity = 10;
export function jarGroups(items: ReturnType<typeof papers>) {
  const groups: (typeof items)[] = [];
  for (let end = items.length; end > 0; end -= capacity) groups.push(items.slice(Math.max(end - capacity, 0), end));
  return groups;
}
export function orderedPlans(plans: Plan[], order: string[] = []) {
  const lookup = new Map(plans.map((plan) => [plan.id, plan]));
  const known = new Set(order);
  return [...plans.filter((p) => !known.has(p.id)), ...Array.from(known).flatMap((id) => lookup.get(id) ?? [])];
}

export function completedPlans(plans: Plan[]) {
  return plans
    .filter((p) => isFinished(p) || p.completions?.length)
    .sort(
      (a, b) =>
        Number(!!b.keepsake?.pinned) - Number(!!a.keepsake?.pinned) ||
        (b.keepsake?.finished ?? b.completions?.at(-1) ?? '').localeCompare(
          a.keepsake?.finished ?? a.completions?.at(-1) ?? '',
        ),
    );
}
