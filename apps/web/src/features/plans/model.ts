import { storedStages } from './artwork';
import { Art, Step, Stage, Plan } from './types';

export * from './types';


export const inks = [
  'oklch(0.65 0.16 35)',
  'oklch(0.72 0.14 82)',
  'oklch(0.61 0.12 165)',
  'oklch(0.58 0.15 248)',
  'oklch(0.63 0.16 302)',
  'oklch(0.64 0.17 355)',
  'oklch(0.49 0.08 var(--hue-b))',
];
export const step = (label = ''): Step => ({ id: crypto.randomUUID(), label });
export const stage = (title = '', ...labels: string[]): Stage => ({
  id: crypto.randomUUID(),
  title,
  steps: (labels.length ? labels : ['']).map(step),
});
export const blank = (): Plan => ({
  id: crypto.randomUUID(),
  title: '',
  ink: inks[0],
  followTheme: true,
  hue: 45,
  tint: 55,
  daily: false,
  paintFirst: false,
  stages: [stage()],
});
export function planLines(text: string) {
  return text.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
}

export function appendSteps(plan: Plan, labels: string[]) {
  const last = plan.stages.at(-1);
  if (!labels.length) return plan;
  return {
    ...plan,
    stages: last
      ? [...plan.stages.slice(0, -1), { ...last, steps: [...last.steps, ...labels.map(step)] }]
      : [stage('Pasos', ...labels)],
  };
}

export function reset(plan: Plan) {
  return {
    ...plan,
    keepsake: plan.counted ? { ...plan.keepsake, finished: undefined, lastRound: storedStages(plan.stages) } : plan.keepsake,
    counted: false,
    stages: plan.stages.map((s) => ({
      ...s,
      steps: s.steps.map((t) => ({
        ...t,
        substeps: t.substeps?.map((a) => ({
          ...a,
          done: false,
          art: undefined,
        })),
        art: undefined,
      })),
    })),
  };
}

export function quick(plan: Plan): Art {
  return plan.favorite ? { gif: plan.favorite } : plan.stamp ? { drawing: plan.stamp } : { ink: plan.ink };
}

export function clean(p: Plan) {
  return {
    ...p,
    title: p.title.trim(),
    stages: p.stages
      .map((s) => ({
        ...s,
        steps: s.steps
          .flatMap((t) =>
            t.label.trim()
              ? [t]
              : (t.substeps ?? [])
                  .filter((a) => a.label.trim())
                  .map((a) => ({
                    id: a.id,
                    label: a.label,
                    art: a.done ? (a.art ?? quick(p)) : undefined,
                    substeps: [],
                  })),
          )
          .map((t) => ({
            ...t,
            substeps: t.substeps?.filter((a) => a.label.trim()),
          })),
      }))
      .filter((s) => s.steps.length),
  };
}
