import { occurrence } from '../../schedule/calendar';
import { useToday } from '../../schedule/useToday';
import { completionChange, matches, normalizeCourseKey, taskView, uniqueCourses } from '../taskDates';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Timing, TodoBucket, TodoItem } from '@laifos/core';
import { blank, stage } from '../model';
import type { Horizon, Plan, Tasks } from '../types';

export const buckets = { today: 'Hoy', week: 'Esta semana', someday: 'Sin prisa' };
export const horizons: Record<Horizon, string> = {
  all: 'Todos',
  today: 'Hoy',
  week: 'Esta semana',
  upcoming: 'Próximos',
  tasks: 'Tareas',
  someday: 'Sin prisa',
  done: 'Hechos',
};
export const filters = Object.keys(horizons) as Horizon[];
export const dates = Object.keys(buckets) as TodoBucket[];

export function usePending(
  { list, write }: Tasks,
  save: (plan: Plan) => void | Promise<boolean>,
  openPlan: (id: string) => void,
  knownCourses: readonly string[] = [],
) {
  const today = useToday();
  const [timing, schedule] = useState<Timing>();
  const [captureCourse, setCaptureCourse] = useState<string>();
  const [rawCourseFilter, selectCourse] = useState<string>();
  const items = list.map((item) => taskView(item, today));
  const courses = useMemo(() => {
    const merged = uniqueCourses(undefined, list);
    const seen = new Map<string, string>();
    for (const c of [...knownCourses, ...merged]) {
      const clean = c.trim();
      const key = normalizeCourseKey(clean);
      if (key && !seen.has(key)) seen.set(key, clean);
    }
    return [...seen.values()].sort((a, b) => a.localeCompare(b, 'es'));
  }, [knownCourses, list]);

  const courseFilter = useMemo(() => {
    if (!rawCourseFilter) return undefined;
    const key = normalizeCourseKey(rawCourseFilter);
    return courses.find((c) => normalizeCourseKey(c) === key);
  }, [courses, rawCourseFilter]);

  const courseCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      if (item.deletedAt || item.done || !item.course) continue;
      const key = normalizeCourseKey(item.course);
      if (!key) continue;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [items]);

  const [view, setView] = useState<Horizon>('all');
  const [bucket, assign] = useState<TodoBucket>('today');
  const [focused, focus] = useState<string>();
  const [confirm, ask] = useState(false);
  const [notice, notify] = useState<{ message: string; undo?: TodoItem }>();
  const converting = useRef(false);
  const matched = items.filter((t) => matches(t, view, today));
  const visible =
    view === 'tasks' && courseFilter
      ? matched.filter((t) => normalizeCourseKey(t.course ?? '') === normalizeCourseKey(courseFilter))
      : matched;
  if (view === 'done') {
    visible.sort((a, b) => (b.completedAt ?? b.updatedAt).localeCompare(a.completedAt ?? a.updatedAt));
  }
  if (view === 'upcoming') {
    const next = (item: TodoItem) => occurrence(item.timing, item.completions, today).next ?? '';
    visible.sort((a, b) => next(a).localeCompare(next(b)));
  }
  const active = visible.find((t) => t.id === focused);
  const counts = (filter: Horizon) => items.filter((t) => matches(t, filter, today)).length;

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => notify(undefined), 5500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  function setCourseFilter(course?: string) {
    setCaptureCourse(undefined);
    selectCourse(course);
  }

  function filter(next: Horizon) {
    setView(next);
    focus(undefined);
    if (next !== 'tasks') setCourseFilter(undefined);
    if (next !== 'all' && next !== 'done' && next !== 'upcoming' && next !== 'tasks') assign(next);
  }

  const candidates = visible.filter(
    (item) => !item.done && (!item.timing || occurrence(item.timing, item.completions, today).available),
  );
  function pick() {
    const pool = candidates.filter((t) => t.id !== focused);
    focus(pool[Math.floor(Math.random() * pool.length)]?.id);
  }

  async function add(text: string, note: string, explicitCourse?: string) {
    const now = new Date().toISOString();
    const resolvedCourse = (explicitCourse ?? captureCourse ?? courseFilter)?.trim() || undefined;
    if (view === 'tasks' && !resolvedCourse) {
      notify({ message: 'Elige una materia para guardar la tarea.' });
      return false;
    }
    const item: TodoItem = {
      id: crypto.randomUUID(),
      timing,
      text,
      note: note || undefined,
      course: resolvedCourse,
      bucket,
      createdAt: now,
      updatedAt: now,
      done: false,
    };
    try {
      if ((await write(item)) === false) {
        notify({ message: 'No se pudo guardar. Inténtalo otra vez.' });
        return false;
      }
    } catch {
      notify({ message: 'No se pudo guardar. Inténtalo otra vez.' });
      return false;
    }
    schedule(undefined);
    if (view !== 'tasks') setCaptureCourse(undefined);
    const hiddenByCourse =
      view === 'tasks' &&
      Boolean(courseFilter) &&
      Boolean(resolvedCourse) &&
      normalizeCourseKey(resolvedCourse!) !== normalizeCourseKey(courseFilter!);
    if (hiddenByCourse) {
      notify({ message: `Tarea guardada en ${resolvedCourse}` });
    } else if (!matches(item, view, today)) {
      notify({
        message: resolvedCourse
          ? 'Tarea guardada'
          : timing
            ? 'Pendiente guardado'
            : 'Añadido a ' + buckets[bucket],
      });
    }
    return true;
  }

  function change(item: TodoItem, patch: Partial<TodoItem>) {
    return write({ ...item, ...patch, updatedAt: new Date().toISOString() });
  }

  async function complete(item: TodoItem) {
    if ((await change(item, completionChange(item, today, new Date().toISOString()))) === false) return;
    focus(undefined);
    notify({ message: !item.done ? 'Pendiente hecho' : 'Pendiente restaurado', undo: item });
  }

  async function remove(item: TodoItem) {
    if ((await change(item, { deletedAt: new Date().toISOString() })) !== false) {
      notify({ message: 'Pendiente eliminado', undo: item });
    }
  }

  function undo() {
    if (!notice?.undo) return;
    const item = notice.undo;
    const current = list.find((t) => t.id === item.id);
    void change(current ?? item, {
      done: item.done,
      completions: item.completions,
      completedAt: item.completedAt,
      completionTimes: item.completionTimes,
      deletedAt: null,
    });
    notify(undefined);
  }

  async function convert(item: TodoItem) {
    if (converting.current) return;
    converting.current = true;
    try {
      const plan = {
        ...blank(),
        title: item.text,
        timing: item.timing,
        completions: item.completions,
        stages: item.note ? [stage('Pasos', item.note)] : [],
      };
      if ((await save(plan)) === false) return;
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
    for (const item of visible) {
      if (item.done) {
        void change(item, item.timing?.repeat ? { done: false, completedAt: null } : { deletedAt });
      }
    }
  }

  return {
    allTodos: list,
    courses,
    courseCounts,
    captureCourse,
    setCaptureCourse,
    courseFilter,
    setCourseFilter,
    today,
    candidates,
    timing,
    schedule,
    view,
    filter,
    counts,
    bucket,
    assign,
    visible,
    active,
    pick,
    focus,
    confirm,
    ask,
    clear,
    notice,
    undo,
    add,
    complete,
    remove,
    change,
    convert,
  };
}

export type PendingState = ReturnType<typeof usePending>;
