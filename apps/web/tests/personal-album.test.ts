import { expect, it } from 'vitest';
import { planSchema, type TodoItem } from '@laifos/core';
import { isFinished, orderedPlans, jarGroups, papers } from '../src/features/album/history';
import { blank, reset, stage } from '../src/features/plans/model';
import { recordFill } from '../src/features/plans/planDates';

it('keeps the last completed drawing when a new round starts', () => {
  const plan = { ...blank(), daily: true, stages: [stage('Steps', 'Start')] };
  const after = structuredClone(plan);
  after.stages[0].steps[0].art = { drawing: 'test' };
  const finished = recordFill(plan, after, '2026-01-01');
  expect(isFinished(finished)).toBe(true);
  const fresh = reset(finished);
  expect(isFinished(fresh)).toBe(false);
  expect(fresh.keepsake?.lastRound?.[0].steps[0].fill?.drawing).toBe('test');
  expect(fresh.completions).toEqual(['2026-01-01']);
  expect(recordFill(finished, plan, '2026-01-01').completions).toEqual([]);
});

it('allows old records and only embeds local JPEG photos', () => {
  const schema = planSchema.shape.keepsake;
  expect(schema.safeParse(undefined).success).toBe(true);
  expect(schema.safeParse({ before: 'remote' }).success).toBe(false);
  expect(schema.safeParse({ after: 'data:image/jpeg;base64,AAAA', note: 'test' }).success).toBe(true);
});

const now = '2026-02-02T12:00:00Z';
it('respects undo, repeated occurrences and removal', () => {
  const todo: TodoItem = {
    id: 'a',
    text: 'Task',
    done: true,
    bucket: 'today',
    createdAt: now,
    updatedAt: now,
    completedAt: now,
  };
  expect(papers([todo])).toHaveLength(1);
  expect(
    papers([
      { ...todo, done: false, completedAt: null },
      { ...todo, deletedAt: now },
    ]),
  ).toHaveLength(0);
  expect(papers([{ ...todo, completions: ['2026-02-01', '2026-02-02'] }])).toHaveLength(2);
});

it('fills from the oldest end without splitting a jar at midnight', () => {
  const rows = Array.from({ length: 21 }, (_, i) => ({
    id: String(i),
    text: 'Done',
    day: '2026-02-01',
    time: '',
    note: undefined,
  }));
  const groups = jarGroups(rows);
  expect(groups.map((g) => g.length)).toEqual([10, 10, 1]);
  expect(groups[0]).toEqual(jarGroups(rows.slice(1))[0]);
  expect(groups.at(-1)?.[0].id).toBe('0');
});
it('puts new plans before a custom order and skips removed plans', () => {
  const list = ['a', 'b', 'c'].map((id) => ({ ...blank(), id }));
  expect(orderedPlans(list, ['c', 'gone', 'b']).map((p) => p.id)).toEqual(['a', 'c', 'b']);
});
