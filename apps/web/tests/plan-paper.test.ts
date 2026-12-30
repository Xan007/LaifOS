import { expect, it } from 'vitest';
import { appendSteps, blank, planLines, quick, reset, stage } from '../src/features/plans/model';
import { recordFill } from '../src/features/plans/planDates';

it('turns pasted lines into separate squares without touching existing strokes', () => {
  const original = { ...blank(), stages: [stage('Uno', 'A'), stage('Dos', 'B')] };
  original.stages[1].steps[0].art = { drawing: 'sample' };
  const next = appendSteps(original, planLines('  C \r\n\r\n D\n'));
  expect(next.stages[0]).toBe(original.stages[0]);
  expect(next.stages[1].steps.map(t => t.label)).toEqual(['B', 'C', 'D']);
  expect(next.stages[1].steps[0].art?.drawing).toBe('sample');
  expect(original.stages[1].steps).toHaveLength(1);
  expect(new Set(next.stages[1].steps.map(t => t.id)).size).toBe(3);
});

it('starts with a single tap and respects custom fills', () => {
  const plan = appendSteps({ ...blank(), stages: [] }, ['A']);
  expect(plan.paintFirst).toBe(false);
  expect(quick(plan)).toEqual({ ink: plan.ink });
  expect(quick({ ...plan, favorite: 'gif' })).toEqual({ gif: 'gif' });
  expect(quick({ ...plan, stamp: 'sample' })).toEqual({ drawing: 'sample' });
  expect(plan.stages[0].steps).toHaveLength(1);
});

it('counts multiple passes on the last square as a single round', () => {
  const plan = { ...blank(), daily: true, stages: [stage('Pasos', 'A')] };
  const draw = (drawing: string) => ({ ...plan, stages: plan.stages.map(s => ({
    ...s, steps: s.steps.map(t => ({ ...t, art: { drawing } })),
  })) });
  const first = recordFill(plan, draw('first'), '2026-01-01');
  const second = recordFill(first, { ...first, stages: draw('second').stages }, '2026-01-01');
  expect(second.completions).toEqual(['2026-01-01']);
  expect(reset(second).stages[0].steps[0].art).toBeUndefined();
});
