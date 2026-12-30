import type { PlanFill, Plan as CorePlan } from '@laifos/core';
import type { Art, Plan } from './types';

export function art(fill?: PlanFill): Art | undefined {
  return fill && { ink: fill.ink, drawing: fill.drawing, mask: fill.mask, gif: fill.gif?.ref };
}

export function fill(value?: Art): PlanFill | undefined {
  if (!value) return;
  const { gif, ...rest } = value;
  return {
    ...rest,
    gif: gif ? { source: gif.startsWith('data:') ? 'local' : 'klipy', ref: gif } : undefined,
  };
}

export function storedStages(stages: Plan['stages']): CorePlan['stages'] {
  return stages.map((s) => ({
    id: s.id,
    title: s.title.trim() || 'Pasos',
    steps: s.steps.map((t) => ({
      id: t.id,
      text: t.label,
      when: t.when,
      done: !!t.art,
      fill: fill(t.art),
      substeps: t.substeps?.map((a) => ({ id: a.id, text: a.label, done: a.done, fill: fill(a.art) })),
    })),
  }));
}
