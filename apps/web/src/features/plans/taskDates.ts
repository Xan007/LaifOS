import type { ClassSlot, TodoItem } from '@laifos/core';
import { describe, occurrence, shift, shortDate, sunday } from '../schedule/calendar';
import type { Horizon } from './types';

export function normalizeCourseKey(name: string): string {
  return name.trim().toLocaleLowerCase('es');
}

export function uniqueCourses(
  classes?: readonly ClassSlot[],
  todos?: readonly TodoItem[],
): string[] {
  const seen = new Map<string, string>();
  for (const slot of classes ?? []) {
    const clean = slot.title.trim();
    const key = normalizeCourseKey(clean);
    if (key && !seen.has(key)) seen.set(key, clean);
  }
  for (const todo of todos ?? []) {
    if (todo.deletedAt) continue;
    const clean = todo.course?.trim() ?? '';
    const key = normalizeCourseKey(clean);
    if (key && !seen.has(key)) seen.set(key, clean);
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, 'es'));
}

export function taskView(item: TodoItem, today: string) {
  const { timing, completions } = item;
  if (!timing?.repeat) return item;
  const status = occurrence(timing, completions, today);
  return item.done && (status.met || status.ended) ? item : { ...item, done: false };
}

export function activeCourseTasks(todos: readonly TodoItem[], today: string) {
  const groups = new Map<string, TodoItem[]>();
  for (const todo of todos) {
    const key = normalizeCourseKey(todo.course ?? '');
    if (!key || todo.deletedAt) continue;
    const item = taskView(todo, today);
    if (item.done) continue;
    const tasks = groups.get(key) ?? [];
    tasks.push(item);
    groups.set(key, tasks);
  }
  return groups;
}

export function completionChange(item: TodoItem, today: string, now: string) {
  const log = item.completions ?? [];
  const repeating = !!item.timing?.repeat;
  const completions = !repeating ? item.completions : item.done ? log.slice(0, -1) : [...log, today];
  const done = !item.done && (!repeating || occurrence(item.timing, completions, today).met);
  if (!repeating) return { done, completions, completedAt: item.done ? null : now };
  // A recurring task only had the most recent timestamp in older vaults.
  const times = log.map((_, index) => item.completionTimes?.[index] ??
    (index === log.length - 1 ? item.completedAt ?? null : null));
  const completionTimes = item.done ? times.slice(0, -1) : [...times, now];
  return { done, completions, completionTimes, completedAt: item.done ? null : now };
}

export function matches(item: TodoItem, filter: Horizon, today: string) {
  const { timing, bucket, done } = item;
  if (filter === 'done') return done;
  if (filter === 'upcoming' && timing) {
    if (done && !timing.repeat) return false;
    const { next, ended } = occurrence(timing, item.completions, today);
    return !!next && next > today && !timing.paused && !ended;
  }
  if (done) return false;
  if (filter === 'tasks') return Boolean(item.course);
  if (filter === 'all') return true;
  if (!timing) return filter === bucket;
  const { next, available, ended } = occurrence(timing, item.completions, today);
  if (filter === 'someday') return !!timing.paused || ended;
  if (filter === 'today') return available;
  return !timing.paused && !ended && !!next && next <= sunday(today);
}

export interface NearbyTask {
  item: TodoItem;
  label?: string;
  urgent: boolean;
  rank: number;
  sortDate: string;
}

export function nearbyTasks(todos: readonly TodoItem[], today: string): NearbyTask[] {
  const tomorrow = shift(today, 1);
  const soonLimit = shift(today, 3);
  const weekLimit = sunday(today);
  const result: NearbyTask[] = [];

  for (const raw of todos) {
    if (raw.deletedAt) continue;
    const item = taskView(raw, today);
    if (item.done) continue;
    const { timing } = item;
    if (timing?.paused) continue;

    if (!timing) {
      if (item.bucket === 'today') {
        result.push({ item, urgent: false, rank: 1, sortDate: today });
      } else if (item.bucket === 'week') {
        result.push({ item, label: 'Esta semana', urgent: false, rank: 3, sortDate: weekLimit });
      }
      continue;
    }

    const status = occurrence(timing, item.completions, today);
    if (status.ended) continue;

    if (!timing.repeat && timing.until && timing.until < today) {
      result.push({
        item,
        label: 'Venció el ' + shortDate(timing.until, today),
        urgent: true,
        rank: 0,
        sortDate: timing.until,
      });
      continue;
    }

    if (status.available) {
      let label: string | undefined;
      if (timing.repeat) {
        label = describe(timing, item.completions ?? [], today);
      } else if (timing.until === today) {
        label = 'Hasta hoy';
      } else if (timing.until) {
        label = 'Hasta el ' + shortDate(timing.until, today);
      }
      result.push({
        item,
        label,
        urgent: false,
        rank: 1,
        sortDate: timing.until ?? timing.start ?? today,
      });
      continue;
    }

    if (status.next && status.next > today) {
      if (status.next <= soonLimit) {
        result.push({
          item,
          label: status.next === tomorrow ? 'Mañana' : shortDate(status.next, today),
          urgent: false,
          rank: 2,
          sortDate: status.next,
        });
      } else if (status.next <= weekLimit) {
        result.push({
          item,
          label: shortDate(status.next, today),
          urgent: false,
          rank: 3,
          sortDate: status.next,
        });
      }
    }
  }

  return result.sort(
    (a, b) =>
      a.rank - b.rank ||
      a.sortDate.localeCompare(b.sortDate) ||
      b.item.updatedAt.localeCompare(a.item.updatedAt),
  );
}

export interface RaffleCandidate {
  item: TodoItem;
  defaultIncluded: boolean;
  tag?: string;
}

export function raffleCandidates(todos: readonly TodoItem[], today: string): RaffleCandidate[] {
  const raw: { item: TodoItem; immediate: boolean; tag?: string; rank: number }[] = [];

  for (const entry of todos) {
    if (entry.deletedAt) continue;
    const item = taskView(entry, today);
    if (item.done) continue;
    const { timing } = item;
    if (timing?.paused) continue;

    if (!timing) {
      const immediate = item.bucket === 'today' || item.bucket === 'week';
      const tag = item.bucket === 'week' ? 'Esta semana' : item.bucket === 'someday' ? 'Sin prisa' : undefined;
      const rank = item.bucket === 'today' ? 1 : item.bucket === 'week' ? 2 : 3;
      raw.push({ item, immediate, tag, rank });
      continue;
    }

    const status = occurrence(timing, item.completions, today);
    if (status.ended || !status.available) continue;
    const overdue = !timing.repeat && !!timing.until && timing.until < today;
    const tag = describe(timing, item.completions ?? [], today) || undefined;
    raw.push({ item, immediate: true, tag, rank: overdue ? 0 : 1 });
  }

  raw.sort((a, b) => a.rank - b.rank || b.item.updatedAt.localeCompare(a.item.updatedAt));
  const immediateCount = raw.filter(entry => entry.immediate).length;
  const preferImmediate = immediateCount >= 2;

  return raw.map(({ item, immediate, tag }) => ({
    item,
    defaultIncluded: preferImmediate ? immediate : true,
    tag,
  }));
}
