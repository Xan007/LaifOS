import {
  burnedDatesSet,
  canSowNextGeneration,
  evaluateWeeklyQuota,
  findPendingBurn,
  soilRichnessLevel,
  treeGrowth,
  treeSeason,
  type HabitGeneration,
  type PendingBurnEvent,
  type WeeklyQuotaStatus,
} from '@laifos/core';
import { civil, local } from '../schedule/calendar';
import { leafHues, speciesFor } from './species';
import type { Habit, Mark } from './types';

export interface LeafRecord {
  date: string;
  type: 'full' | 'minimal';
}

export function leafFor(marks: Mark[] = []): 'full' | 'minimal' | undefined {
  return marks.includes('pos') ? 'full' : marks.includes('minimal') ? 'minimal' : undefined;
}

export function leaves(habit: Habit): LeafRecord[] {
  return Object.entries(habit.log).flatMap(([date, marks]) => {
    const type = leafFor(marks);
    return type ? [{ date, type }] : [];
  }).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

export function lastCompletedDate(habit: Pick<Habit, 'generations'>): string | undefined {
  const gens = habit.generations;
  return gens?.length ? gens[gens.length - 1].completedDate : undefined;
}

export function currentGenerationLeaves(habit: Habit): LeafRecord[] {
  const cutoff = lastCompletedDate(habit);
  const all = leaves(habit);
  if (!cutoff) return all;
  return all.filter((entry) => civil(new Date(entry.date)) > cutoff);
}

export function activeCanopyLeaves(habit: Habit, keepDate?: string | null): LeafRecord[] {
  const burned = burnedDatesSet(habit);
  const current = currentGenerationLeaves(habit);
  if (!burned.size) return current;
  return current.filter((entry) => {
    const dayCivil = civil(new Date(entry.date));
    if (keepDate && (entry.date === keepDate || dayCivil === keepDate)) return true;
    return !burned.has(dayCivil);
  });
}

export function partitionLeavesByGeneration(habit: Habit): {
  current: LeafRecord[];
  archived: { generation: HabitGeneration; index: number; leaves: LeafRecord[] }[];
} {
  const all = leaves(habit);
  const gens = habit.generations ?? [];
  if (!gens.length) return { current: all, archived: [] };

  const archived = gens.map((generation, index) => {
    const prevCutoff = index > 0 ? gens[index - 1].completedDate : undefined;
    const items = all.filter((entry) => {
      const day = civil(new Date(entry.date));
      return day <= generation.completedDate && (!prevCutoff || day > prevCutoff);
    });
    return { generation, index, leaves: items };
  });
  const cutoff = gens[gens.length - 1].completedDate;
  const current = all.filter((entry) => civil(new Date(entry.date)) > cutoff);
  return { current, archived };
}

export function generationOrderLabel(number: number): string {
  return `${number}.º árbol`;
}

export type TreeVitality = 'vibrant' | 'autumn' | 'dormant';

export interface VitalityInfo {
  state: TreeVitality;
  daysSinceLastLeaf: number | null;
  reawakening: boolean;
  dryness: number;
  autumnAt: number;
  dormantAt: number;
  label: string;
}

export function treeVitality(habit: Habit, today = new Date()): VitalityInfo {
  const dates = activeCanopyLeaves(habit).map(l => civil(new Date(l.date)));
  const result = treeSeason({ schedule: habit.rhythm, daysOfWeek: habit.days, roots: habit.roots }, dates, civil(today));
  const labels = {
    vibrant: result.reawakening ? 'Despertó, volvió el color a la copa' : 'Vivo',
    autumn: 'Se está secando, una hoja hoy le devuelve el color',
    dormant: 'Árbol seco en reposo, una hoja lo despierta',
  };
  return {
    ...result,
    daysSinceLastLeaf: dates.length ? result.missed : null,
    label: dates.length ? labels[result.state] : 'Listo para brotar',
  };
}

export function color(habit: Habit, type: 'full' | 'minimal') {
  const [full, minimal] = leafHues(habit, speciesFor(habit));
  return leafTone(type === 'full' ? full : minimal, type === 'minimal');
}

export function leafTone(hue: number, minimal = false) {
  return minimal
    ? `oklch(var(--tree-leaf-min-l, 0.68) var(--tree-leaf-min-c, 0.11) ${hue})`
    : `oklch(var(--tree-leaf-full-l, 0.54) var(--tree-leaf-full-c, 0.105) ${hue})`;
}

export function growthFor(habit: Habit) {
  const current = currentGenerationLeaves(habit);
  const completedCount = habit.generations?.length ?? 0;
  const growth = treeGrowth(
    {
      schedule: habit.rhythm,
      daysOfWeek: habit.days,
      generations: habit.generations,
      burnedLeaves: habit.burnedLeaves,
    },
    current.map(l => ({ date: civil(new Date(l.date)), leafType: l.type, positiveCount: 1 })),
  );
  return {
    ...growth,
    matureDates: new Set(growth.matured.map(day => local(day).toDateString())),
    fruitCount: growth.fruits,
    soilLevel: soilRichnessLevel(growth.structuralTotal, completedCount),
    canRebirth: canSowNextGeneration(growth.structuralTotal),
    generationNumber: completedCount + 1,
  };
}

function toQuotaInputs(habit: Habit) {
  const logs = leaves(habit).map((l) => ({
    date: civil(new Date(l.date)),
    leafType: l.type,
    positiveCount: 1,
  }));
  const input = {
    schedule: habit.rhythm,
    daysOfWeek: habit.days,
    timing: habit.timing,
    weeklyTarget: habit.weeklyTarget,
    paused: habit.paused,
    pausedWeekStart: habit.pausedWeekStart,
    burnedLeaves: habit.burnedLeaves,
    lastQuotaCheckWeek: habit.lastQuotaCheckWeek,
    generations: habit.generations,
  };
  return { input, logs };
}

export function weeklyQuotaFor(habit: Habit, today = new Date()): WeeklyQuotaStatus {
  const { input, logs } = toQuotaInputs(habit);
  return evaluateWeeklyQuota(input, logs, civil(today));
}

export function pendingBurnFor(habit: Habit, today = new Date()): PendingBurnEvent | null {
  const { input, logs } = toQuotaInputs(habit);
  return findPendingBurn(input, logs, civil(today));
}
