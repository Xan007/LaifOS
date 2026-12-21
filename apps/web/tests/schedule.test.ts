import { expect, it } from 'vitest';
import { timingSchema, todoItemSchema, type Timing, type TodoItem } from '@laifos/core';
import { describe, occurrence, shift } from '../src/features/schedule/calendar';
import { matches, taskView } from '../src/features/plans/taskDates';
import { blank, reset, stage } from '../src/features/plans/model';
import { canRestart, recordFill } from '../src/features/plans/planDates';

const twice: Timing = { repeat: { kind: 'quota', period: 'month', times: 2 } };
const today = '2028-02-29';
const now = today + 'T12:00:00Z';
const item: TodoItem = {
  id: 'one', text: 'Test', createdAt: now, updatedAt: now, done: false, bucket: 'week',
};

it('keeps existing tasks and rejects impossible dates and reversed ranges', () => {
  expect(todoItemSchema.parse(item)).toEqual(item);
  expect(matches(item, 'week', today)).toBe(true);
  expect(timingSchema.safeParse({ start: '2027-02-29' }).success).toBe(false);
  expect(timingSchema.safeParse({ start: today, until: '2028-02-28' }).success).toBe(false);
});

it('allows two completions on any day and carries no debt into a new month', () => {
  const log = [today, today];
  expect(occurrence(twice, log, today)).toMatchObject({ count: 2, met: true, next: '2028-03-01' });
  expect(occurrence(twice, log, '2028-03-01')).toMatchObject({ count: 0, available: true });
  expect(occurrence(twice, [today], '2028-05-20').count).toBe(0);
  const saved = { ...item, timing: twice, completions: log, done: true };
  expect(taskView(saved, today).done).toBe(true);
  expect(matches(saved, 'upcoming', today)).toBe(true);
  expect(matches(saved, 'today', today)).toBe(false);
  expect(taskView(saved, '2028-03-01').done).toBe(false);
});

it('starts weeks on Monday and respects pauses and skips', () => {
  const weekly: Timing = { repeat: { kind: 'quota', period: 'week', times: 1 } };
  const sunday = '2026-12-20';
  const monday = '2026-12-21';
  expect(occurrence(weekly, [sunday], monday).count).toBe(0);
  expect(occurrence({ ...weekly, paused: true }, [], monday).available).toBe(false);
  const resumeOn = occurrence(weekly, [], sunday).skipTo;
  expect(resumeOn).toBe(monday);
  expect(occurrence({ ...weekly, resumeOn }, [], sunday).available).toBe(false);
  expect(occurrence({ ...weekly, resumeOn }, [], monday).available).toBe(true);
});

it('computes intervals from completion, including short months and daylight changes', () => {
  const interval: Timing = { repeat: { kind: 'interval', every: 15, unit: 'day', anchor: today } };
  expect(occurrence(interval, [today], '2028-03-03').next).toBe('2028-03-15');
  expect(occurrence(interval, [today], '2028-03-16').available).toBe(true);
  expect(shift('2028-01-31', 1, 'month')).toBe(today);
  expect(shift('2027-01-31', 1, 'month')).toBe('2027-02-28');
  expect(shift('2026-03-08', 1)).toBe('2026-03-09');
});

it('respects specific weekdays and the end of a series', () => {
  const timing: Timing = { repeat: { kind: 'weekdays', days: [0, 3] } };
  expect(occurrence(timing, [], '2026-12-20').next).toBe('2026-12-21');
  expect(occurrence(timing, ['2026-12-21'], '2026-12-21').next).toBe('2026-12-24');
  expect(occurrence({ ...timing, until: '2026-12-23' }, [], '2026-12-22').ended).toBe(true);
});

it('shows future windows and keeps passed deadlines actionable', () => {
  const task = { ...item, timing: { start: today, until: '2028-03-04' } };
  expect(matches(task, 'upcoming', '2028-02-27')).toBe(true);
  expect(matches(task, 'today', '2028-03-03')).toBe(true);
  const due = { ...item, timing: { until: today } };
  expect(matches(due, 'today', '2028-03-01')).toBe(true);
  expect(describe(due.timing, [], '2028-03-01')).toContain('Venció');
});

it('counts a finished post-it once, preserves history and never clears work at rollover', () => {
  const plan = { ...blank(), timing: twice, stages: [stage('Steps', 'First')] };
  const filled = structuredClone(plan);
  filled.stages[0].steps[0].art = { ink: 'test' };
  const once = recordFill(plan, filled, today);
  expect(once.completions).toEqual([today]);
  expect(recordFill(once, once, today).completions).toEqual([today]);
  expect(recordFill(once, plan, today).completions).toEqual([]);
  const next = reset(once);
  expect(next.completions).toEqual([today]);
  const final = recordFill(next, { ...next, stages: filled.stages }, today);
  expect(canRestart(final, today)).toBe(false);
  expect(canRestart(final, '2028-03-01')).toBe(true);
  expect(final.stages[0].steps[0].art).toBeDefined();
});
