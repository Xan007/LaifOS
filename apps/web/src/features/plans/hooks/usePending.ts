import { occurrence } from '../../schedule/calendar';
import { useToday } from '../../schedule/useToday';
import { matches, taskView } from '../taskDates';
import { useEffect, useRef, useState } from 'react';
import type { Timing, TodoBucket, TodoItem } from '@laifos/core';
import { blank, stage } from '../model';
import type { Horizon, Plan, Tasks } from '../types';

export const buckets = { today: 'Hoy', week: 'Esta semana', someday: 'Sin prisa' };
export const horizons = { all: 'Todos', ...buckets, upcoming: 'Próximos', done: 'Hechos' };
export const filters = Object.keys(horizons) as Horizon[];
export const dates = Object.keys(buckets) as TodoBucket[];

export function usePending(
  { list, write }: Tasks,
  save: (plan: Plan) => void | Promise<boolean>,
  openPlan: (id: string) => void,
) {
  const today = useToday();
  const [timing, schedule] = useState<Timing>();
  const items = list.map(item => taskView(item, today));
  const [view, setView] = useState<Horizon>('all');
  const [bucket, assign] = useState<TodoBucket>('someday');
  const [focused, focus] = useState<string>();
  const [confirm, ask] = useState(false);
  const [notice, notify] = useState<{ message: string; undo?: TodoItem }>();
  const converting = useRef(false);
  const visible = items.filter(t => matches(t, view, today));
  if (view === 'done') {
    visible.sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt));
  }
  if (view === 'upcoming') {
    const next = (item: TodoItem) => occurrence(item.timing, item.completions, today).next ?? '';
    visible.sort((a, b) => next(a).localeCompare(next(b)));
  }
  const active = visible.find(t => t.id === focused);
  const counts = (filter: Horizon) => items.filter(t => matches(t, filter, today)).length;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => notify(undefined), 5500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function filter(next: Horizon) {
    setView(next);
    focus(undefined);
    if (next !== 'all' && next !== 'done' && next !== 'upcoming') assign(next);
  }

  const candidates = visible.filter(item => !item.done &&
    (!item.timing || occurrence(item.timing, item.completions, today).available));
  function pick() {
    const pool = candidates.filter(t => t.id !== focused);
    focus(pool[Math.floor(Math.random() * pool.length)]?.id);
  }

  function add(text: string, note: string) {
    const now = new Date().toISOString();
    const item = {
      id: crypto.randomUUID(), timing, text, note: note || undefined, bucket,
      createdAt: now, updatedAt: now, done: false,
    };
    void write(item);
    schedule(undefined);
    if (!matches(item, view, today)) notify({ message: timing ? 'Pendiente guardado' : 'Añadido a ' + buckets[bucket] });
  }

  function change(item: TodoItem, patch: Partial<TodoItem>) {
    return write({ ...item, ...patch, updatedAt: new Date().toISOString() });
  }

  async function complete(item: TodoItem) {
    const log = item.completions ?? [];
    const repeating = !!item.timing?.repeat;
    const completions = !repeating ? item.completions : item.done ? log.slice(0, -1) : [...log, today];
    const done = !item.done && (!repeating || occurrence(item.timing, completions, today).met);
    if (await change(item, { done, completions, completedAt: item.done ? null : new Date().toISOString() }) === false) return;
    focus(undefined);
    notify({ message: !item.done ? 'Pendiente hecho' : 'Pendiente restaurado', undo: item });
  }

  async function remove(item: TodoItem) {
    if (await change(item, { deletedAt: new Date().toISOString() }) !== false) {
      notify({ message: 'Pendiente eliminado', undo: item });
    }
  }

  function undo() {
    if (!notice?.undo) return;
    const item = notice.undo;
    const current = list.find(t => t.id === item.id);
    void change(current ?? item, { done: item.done, completions: item.completions, completedAt: item.completedAt, deletedAt: null });
    notify(undefined);
  }

  async function convert(item: TodoItem) {
    if (converting.current) return;
    converting.current = true;
    try {
      const plan = {
        ...blank(), title: item.text, timing: item.timing, completions: item.completions,
        stages: item.note ? [stage('Pasos', item.note)] : [],
      };
      if (await save(plan) === false) return;
      await change(item, { timing: undefined, done: true, completedAt: new Date().toISOString() });
      notify(undefined);
      openPlan(plan.id);
    } finally {
      converting.current = false;
    }
  }

  function clear() {
    ask(false);
    notify(undefined);
    const deletedAt = new Date().toISOString();
    for (const item of visible) if (item.done) void change(item, item.timing?.repeat ? { done: false, completedAt: null } : { deletedAt });
  }

  return {
    today, candidates, timing, schedule, view, filter, counts, bucket, assign, visible, active, pick, focus, confirm, ask, clear,
    notice, undo, add, complete, remove, change, convert,
  };
}

export type PendingState = ReturnType<typeof usePending>;
