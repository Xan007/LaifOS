import { expect, it } from 'vitest';
import { timingSchema, todoItemSchema, type Plan as CorePlan, type Timing, type TodoItem } from '@laifos/core';
import { describe, occurrence, shift } from '../src/features/schedule/calendar';
import { activeCourseTasks, matches, nearbyTasks, raffleCandidates, taskView, uniqueCourses } from '../src/features/plans/taskDates';
import { blank, reset, stage } from '../src/features/plans/model';
import { canRestart, getPlanAttention, getTodayPlans, isNewCycleReady, recordFill, resetCorePlan } from '../src/features/plans/planDates';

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
  expect(isNewCycleReady(final, '2028-03-01')).toBe(true);
  expect(final.stages[0].steps[0].art).toBeDefined();
});

it('keeps future deadlines actionable today and omits completed one-offs from upcoming', () => {
  const deadline = { ...item, id: 'due-soon', bucket: 'someday' as const, timing: { until: '2028-03-02' } };
  expect(occurrence(deadline.timing, [], today).available).toBe(true);
  expect(matches(deadline, 'today', today)).toBe(true);
  expect(matches({ ...deadline, done: true }, 'upcoming', today)).toBe(false);
});

it('surfaces nearby tasks for Hoy in priority order and excludes someday/paused items', () => {
  const overdue = { ...item, id: 'overdue', bucket: 'someday' as const, timing: { until: '2028-02-27' } };
  const forToday = { ...item, id: 'for-today', bucket: 'today' as const };
  const tomorrow = { ...item, id: 'tomorrow', bucket: 'someday' as const, timing: { start: '2028-03-01' } };
  const thisWeek = { ...item, id: 'this-week', bucket: 'week' as const };
  const someday = { ...item, id: 'someday', bucket: 'someday' as const };
  const paused = { ...item, id: 'paused', bucket: 'today' as const, timing: { paused: true, repeat: twice.repeat } };

  const list = nearbyTasks([someday, thisWeek, tomorrow, forToday, overdue, paused], today);
  expect(list.map(entry => entry.item.id)).toEqual(['overdue', 'for-today', 'tomorrow', 'this-week']);
  expect(list[0]).toMatchObject({ urgent: true });
  expect(list[2]?.label).toBe('Mañana');
  expect(list[3]?.label).toBe('Esta semana');
});

it('builds raffle candidates with sensible defaults and excludes future-started or paused tasks', () => {
  const t1 = { ...item, id: 't1', bucket: 'today' as const };
  const t2 = { ...item, id: 't2', bucket: 'week' as const };
  const t3 = { ...item, id: 't3', bucket: 'someday' as const };
  const future = { ...item, id: 'future', bucket: 'today' as const, timing: { start: '2028-03-10' } };

  const candidates = raffleCandidates([t1, t2, t3, future], today);
  expect(candidates.map(c => ({ id: c.item.id, included: c.defaultIncluded }))).toEqual([
    { id: 't1', included: true },
    { id: 't2', included: true },
    { id: 't3', included: false },
  ]);

  const fallback = raffleCandidates([t1, t3], today);
  expect(fallback.every(c => c.defaultIncluded)).toBe(true);
});

it('surfaces recurring, dated, and in-progress plans gently and resets core plans without losing history', () => {
  const basePlan: CorePlan = {
    id: 'p1',
    title: 'Orden semanal',
    cadence: 'once',
    colorHue: 165,
    tapBehavior: 'quick-fill',
    timing: { repeat: { kind: 'interval', every: 1, unit: 'week', anchor: '2028-02-20' } },
    completions: ['2028-02-20'],
    counted: true,
    stages: [{ id: 's1', title: 'Pasos', steps: [{ id: 'st1', text: 'Escritorio', done: true }] }],
    createdAt: now,
    updatedAt: now,
  };
  const inProgress: CorePlan = {
    ...basePlan,
    id: 'p2',
    title: 'Proyecto',
    timing: undefined,
    completions: undefined,
    counted: false,
    stages: [{
      id: 's2',
      title: 'Pasos',
      steps: [
        { id: 'a', text: 'Paso 1', done: true },
        { id: 'b', text: 'Paso 2', done: false },
      ],
    }],
  };
  const untouched: CorePlan = {
    ...inProgress,
    id: 'p3',
    title: 'Sin empezar',
    stages: [{ id: 's3', title: 'Pasos', steps: [{ id: 'c', text: 'Paso 1', done: false }] }],
  };

  expect(getPlanAttention(basePlan, today)).toMatchObject({ kind: 'new-round', isDueToday: true });
  expect(getPlanAttention(inProgress, today)).toMatchObject({ kind: 'in-progress', isDueToday: false, nextStep: 'Paso 2' });
  expect(getPlanAttention(untouched, today)).toBeNull();
  expect(getTodayPlans([untouched, inProgress, basePlan], today).map(p => p.id)).toEqual(['p1', 'p2']);

  const restarted = resetCorePlan(basePlan);
  expect(restarted.counted).toBe(false);
  expect(restarted.completions).toEqual(['2028-02-20']);
  expect(restarted.stages[0]?.steps[0]?.done).toBe(false);
});

it('filters class-linked tareas and deduplicates courses cleanly', () => {
  const tarea: TodoItem = { ...item, id: 't-uni', course: 'Cálculo II', bucket: 'week' };
  const normal: TodoItem = { ...item, id: 't-reg', bucket: 'today' };
  const groups = activeCourseTasks([tarea, normal, { ...tarea, done: true },
    { ...tarea, deletedAt: item.updatedAt }, { ...tarea, id: 'other', course: ' cálculo II ' }], today);
  expect([...groups.keys()]).toEqual(['cálculo ii']);
  expect(groups.get('cálculo ii')?.map(task => task.id)).toEqual(['t-uni', 'other']);
  expect(matches(tarea, 'tasks', today)).toBe(true);
  expect(matches(normal, 'tasks', today)).toBe(false);
  expect(matches({ ...tarea, done: true }, 'tasks', today)).toBe(false);
  expect(
    uniqueCourses(
      [
        { id: 'c1', title: 'Cálculo II', day: 0, start: '08:00', end: '10:00', room: '', teacher: '' },
        { id: 'c2', title: 'cálculo ii', day: 2, start: '08:00', end: '10:00', room: '', teacher: '' },
        { id: 'c3', title: 'Álgebra', day: 1, start: '10:00', end: '12:00', room: '', teacher: '' },
      ],
      [tarea],
    ),
  ).toEqual(['Álgebra', 'Cálculo II']);
});
