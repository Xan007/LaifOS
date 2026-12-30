import type { TodoItem } from '@laifos/core';
import { matches, taskView } from '../plans/taskDates';
import { occurrence } from '../schedule/calendar';

export type Frequency = 'once' | 'day' | 'week';

export function blockTasks(todos: TodoItem[], today: string) {
  const priority = (item: TodoItem) => item.blockMinutes ? 2 : Number(matches(item, 'today', today));
  return todos.map(item => taskView(item, today))
    .filter(item => !item.deletedAt && !item.done && occurrence(item.timing, item.completions, today).available)
    .sort((a, b) => priority(b) - priority(a) || b.updatedAt.localeCompare(a.updatedAt));
}

export function recentBlocks(todos: TodoItem[]) {
  const key = (item: TodoItem) => item.text.trim().toLocaleLowerCase('es');
  const seen = new Set(todos.filter(item => !item.deletedAt && (!item.done || item.timing?.repeat)).map(key));
  return todos.filter(item => item.blockMinutes && item.done && !item.deletedAt && !item.timing)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .filter(item => {
      if (seen.has(key(item))) return false;
      seen.add(key(item));
      return true;
    }).slice(0, 3);
}

export function newBlockTask(text: string, frequency: Frequency, today: string): TodoItem {
  const now = new Date().toISOString();
  return {
    id: crypto.randomUUID(), text: text.trim(), done: false, bucket: 'today', createdAt: now, updatedAt: now,
    timing: frequency === 'once' ? undefined : {
      repeat: { kind: 'interval', every: 1, unit: frequency, anchor: today },
    },
  };
}

export function blockPrompt(title: string, minutes: number, finished: boolean) {
  const task = title ? 'Tarea: ' + JSON.stringify(title) + '.' : '';
  const moment = finished ? 'Puse un temporizador de ' + minutes + ' minutos. ¿Qué paso pequeño puedo dejar para la próxima?'
    : 'Tengo ' + minutes + ' minutos. Dime por dónde empezar con una sola acción concreta.';
  return [task, moment, 'Una frase corta, sin presión.'].filter(Boolean).join(' ');
}

export const MIN_RANDOM_BLOCK_MINUTES = 2;
export const MAX_RANDOM_BLOCK_MINUTES = 60;

export function clampBlockMax(value: number): number {
  if (!Number.isFinite(value)) return 15;
  return Math.min(MAX_RANDOM_BLOCK_MINUTES, Math.max(MIN_RANDOM_BLOCK_MINUTES, Math.floor(value)));
}

export function randomBlockMinutes(
  maxMinutes: number,
  previous?: number,
  rand: () => number = Math.random,
): number {
  const max = clampBlockMax(maxMinutes);
  if (max <= MIN_RANDOM_BLOCK_MINUTES) return MIN_RANDOM_BLOCK_MINUTES;
  const pool: number[] = [];
  for (let m = MIN_RANDOM_BLOCK_MINUTES; m <= max; m += 1) {
    if (m !== previous) pool.push(m);
  }
  const index = Math.floor(Math.max(0, Math.min(0.999999, rand())) * pool.length);
  return pool[index] ?? MIN_RANDOM_BLOCK_MINUTES;
}

const LUCKY_VERDICTS = ['Regalado', 'Salió cortico', 'Premio rápido'] as const;
const MID_VERDICTS = ['Punto justo', 'Buen trato', 'Al grano'] as const;
const BOLD_VERDICTS = ['Modo reto', 'Ronda seria', 'A por todo'] as const;

export function buildRollSequence(
  maxMinutes: number,
  finalMinutes: number,
  steps = 11,
  rand: () => number = Math.random,
): number[] {
  const max = clampBlockMax(maxMinutes);
  const target = Math.min(max, Math.max(MIN_RANDOM_BLOCK_MINUTES, Math.floor(finalMinutes)));
  if (max <= MIN_RANDOM_BLOCK_MINUTES || steps <= 1) return [target];

  const seq: number[] = [];
  for (let i = 0; i < steps - 1; i += 1) {
    const isPenultimate = i === steps - 2;
    const prev = seq[i - 1];
    const pool: number[] = [];
    for (let m = MIN_RANDOM_BLOCK_MINUTES; m <= max; m += 1) {
      if (m === prev) continue;
      if (isPenultimate && m === target) continue;
      pool.push(m);
    }
    if (pool.length === 0) {
      seq.push(prev === MIN_RANDOM_BLOCK_MINUTES ? max : MIN_RANDOM_BLOCK_MINUTES);
    } else {
      const idx = Math.floor(Math.max(0, Math.min(0.999999, rand())) * pool.length);
      seq.push(pool[idx]!);
    }
  }
  seq.push(target);
  return seq;
}

export function buildSlotStrip(
  maxMinutes: number,
  startMinutes: number,
  finalMinutes: number,
  travelSlots = 24,
  rand: () => number = Math.random,
): number[] {
  const max = clampBlockMax(maxMinutes);
  const clampVal = (v: number) => Math.min(max, Math.max(MIN_RANDOM_BLOCK_MINUTES, Math.floor(v)));
  const start = clampVal(startMinutes);
  const target = clampVal(finalMinutes);
  if (max <= MIN_RANDOM_BLOCK_MINUTES) return [2, 2, 2];

  const pickExcept = (excluded: readonly number[]) => {
    const pool: number[] = [];
    for (let m = MIN_RANDOM_BLOCK_MINUTES; m <= max; m += 1) {
      if (!excluded.includes(m)) pool.push(m);
    }
    if (pool.length === 0) return target;
    const idx = Math.floor(Math.max(0, Math.min(0.999999, rand())) * pool.length);
    return pool[idx]!;
  };

  const totalTravel = Math.max(1, Math.floor(travelSlots));
  const strip: number[] = [pickExcept([start]), start];
  for (let i = 0; i < totalTravel - 1; i += 1) {
    const prev = strip[strip.length - 1]!;
    const isBeforeTarget = i === totalTravel - 2;
    strip.push(pickExcept(isBeforeTarget ? [prev, target] : [prev]));
  }
  strip.push(target);
  strip.push(pickExcept([target]));
  return strip;
}

export type SlotFinishStyle = 'overshoot' | 'undershoot' | 'clean';

export interface SlotFinishSpec {
  style: SlotFinishStyle;
  duration: number;
  offsetFraction: number;
  hangMs: number;
}

export function pickSlotFinish(rand: () => number = Math.random): SlotFinishSpec {
  const r1 = rand();
  const r2 = rand();
  const r3 = rand();
  const style: SlotFinishStyle = r1 < 0.48 ? 'overshoot' : r1 < 0.84 ? 'undershoot' : 'clean';
  const duration = Number((4.1 + Math.max(0, Math.min(1, r2)) * 1.0).toFixed(2));
  const offsetFraction = style === 'clean' ? 0 : 0.36 + Math.max(0, Math.min(1, r3)) * 0.16;
  const hangMs = style === 'clean' ? 0 : Math.round(140 + Math.max(0, Math.min(1, r3)) * 90);
  return { style, duration, offsetFraction, hangMs };
}

export function rollVerdict(
  minutes: number,
  maxMinutes: number,
  seed = 0,
): { label: string; lucky: boolean } {
  const max = clampBlockMax(maxMinutes);
  const ratio = (minutes - MIN_RANDOM_BLOCK_MINUTES) / Math.max(1, max - MIN_RANDOM_BLOCK_MINUTES);
  const index = Math.abs(Math.floor(seed));
  if (minutes <= 3 || ratio <= 0.25) {
    return { label: LUCKY_VERDICTS[index % LUCKY_VERDICTS.length]!, lucky: true };
  }
  if (ratio >= 0.78) {
    return { label: BOLD_VERDICTS[index % BOLD_VERDICTS.length]!, lucky: false };
  }
  return { label: MID_VERDICTS[index % MID_VERDICTS.length]!, lucky: false };
}
