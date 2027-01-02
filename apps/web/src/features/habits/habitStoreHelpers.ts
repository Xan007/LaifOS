import {
  dailyLeaf,
  reconcileBurnedLeaves,
  type Habit as CoreHabit,
  type HabitLog as CoreHabitLog,
} from '@laifos/core';
import { local } from '../schedule/calendar';
import type { Habit, HabitDraft, Mark } from './types';

export function buildLogId(habitId: string, date: string): string {
  return `hlog-${habitId}-${date}`;
}

export function toUiHabit(core: CoreHabit, logs: readonly CoreHabitLog[]): Habit {
  const logMap: Record<string, Mark[]> = {};
  const pendingReviews: Record<string, boolean> = {};
  const leafNotes: Record<string, string> = {};
  const leafSlots: Record<string, string> = {};
  for (const entry of logs) {
    if (entry.habitId !== core.id) continue;
    const marks: Mark[] = [];
    for (let i = 0; i < entry.positiveCount; i += 1) {
      marks.push(dailyLeaf(entry) === 'minimal' ? 'minimal' : 'pos');
    }
    for (let i = 0; i < entry.negativeCount; i += 1) marks.push('neg');
    const key = local(entry.date).toDateString();
    if (marks.length) logMap[key] = [...(logMap[key] ?? []), ...marks];
    if (entry.pendingReview && dailyLeaf(entry)) pendingReviews[key] = true;
    if (entry.note && dailyLeaf(entry)) leafNotes[key] = entry.note;
    if (entry.slotId && entry.positiveCount > 0) leafSlots[key] = entry.slotId;
  }
  return {
    id: core.id,
    successDefinition: core.successDefinition,
    minimalDefinition: core.minimalDefinition,
    contextNote: core.contextNote,
    whyWant: core.whyWant,
    whyAvoid: core.whyAvoid,
    species: core.species,
    fullLeafHue: core.fullLeafHue,
    minimalLeafHue: core.minimalLeafHue,
    generations: core.generations,
    roots: core.roots,
    weeklyTarget: core.weeklyTarget,
    pausedWeekStart: core.pausedWeekStart,
    linkedTraining: core.linkedTraining,
    burnedLeaves: core.burnedLeaves,
    lastQuotaCheckWeek: core.lastQuotaCheckWeek,
    label: core.name,
    kind: core.type,
    positiveLabel: core.positiveLabel,
    negativeLabel: core.negativeLabel,
    rhythm: core.schedule,
    timing: core.timing,
    days: core.daysOfWeek ?? [],
    reminder: core.reminderTime ?? undefined,
    pinnedInHoy: core.pinnedToToday,
    paused: core.paused,
    log: logMap,
    pendingReviews,
    leafNotes,
    leafSlots: Object.keys(leafSlots).length ? leafSlots : undefined,
  };
}

export function buildNewCoreHabit(data: HabitDraft, order: number, now: string): CoreHabit {
  return {
    successDefinition: data.successDefinition,
    minimalDefinition: data.minimalDefinition,
    contextNote: data.contextNote,
    whyWant: data.whyWant,
    whyAvoid: data.whyAvoid,
    species: data.species,
    fullLeafHue: data.fullLeafHue,
    minimalLeafHue: data.minimalLeafHue,
    weeklyTarget: data.weeklyTarget,
    linkedTraining: data.linkedTraining,
    id: crypto.randomUUID(),
    name: data.label.trim(),
    type: data.kind,
    positiveLabel: data.positiveLabel,
    negativeLabel: data.negativeLabel,
    schedule: data.rhythm,
    timing: data.timing,
    daysOfWeek: data.days,
    reminderTime: data.reminder ?? null,
    pinnedToToday: data.pinnedInHoy,
    paused: false,
    order,
    createdAt: now,
    updatedAt: now,
  };
}

export function mergeHabitPatch(
  item: CoreHabit,
  patch: Partial<Omit<Habit, 'id'>>,
  now: string,
): CoreHabit {
  return {
    ...item,
    successDefinition: patch.successDefinition ?? item.successDefinition,
    minimalDefinition: patch.minimalDefinition ?? item.minimalDefinition,
    contextNote: 'contextNote' in patch ? patch.contextNote : item.contextNote,
    whyWant: 'whyWant' in patch ? patch.whyWant : item.whyWant,
    whyAvoid: 'whyAvoid' in patch ? patch.whyAvoid : item.whyAvoid,
    species: patch.species ?? item.species,
    fullLeafHue: patch.fullLeafHue ?? item.fullLeafHue,
    minimalLeafHue: patch.minimalLeafHue ?? item.minimalLeafHue,
    generations: 'generations' in patch ? patch.generations : item.generations,
    roots: patch.roots ?? item.roots,
    weeklyTarget: 'weeklyTarget' in patch ? patch.weeklyTarget : item.weeklyTarget,
    pausedWeekStart: 'pausedWeekStart' in patch ? patch.pausedWeekStart : item.pausedWeekStart,
    linkedTraining: 'linkedTraining' in patch ? patch.linkedTraining : item.linkedTraining,
    burnedLeaves: 'burnedLeaves' in patch ? patch.burnedLeaves : item.burnedLeaves,
    lastQuotaCheckWeek:
      'lastQuotaCheckWeek' in patch ? patch.lastQuotaCheckWeek : item.lastQuotaCheckWeek,
    name: patch.label !== undefined ? patch.label : item.name,
    type: patch.kind ?? item.type,
    positiveLabel:
      patch.positiveLabel !== undefined ? patch.positiveLabel : item.positiveLabel,
    negativeLabel:
      patch.negativeLabel !== undefined ? patch.negativeLabel : item.negativeLabel,
    timing: 'timing' in patch ? patch.timing : item.timing,
    schedule: patch.rhythm ?? item.schedule,
    daysOfWeek: patch.days ?? item.daysOfWeek,
    reminderTime: 'reminder' in patch ? (patch.reminder ?? null) : item.reminderTime,
    pinnedToToday: patch.pinnedInHoy ?? item.pinnedToToday,
    paused: patch.paused ?? item.paused,
    updatedAt: now,
  };
}

export function reconcileHabitAfterLogChange(
  habit: CoreHabit | undefined,
  habitLogs: readonly CoreHabitLog[],
  now: string,
): CoreHabit | null {
  if (!habit?.burnedLeaves?.length) return null;
  const reconciled = reconcileBurnedLeaves(habit, habitLogs);
  if (reconciled === habit.burnedLeaves) return null;
  return {
    ...habit,
    burnedLeaves: reconciled,
    updatedAt: now,
  };
}

export function buildNextGenerationPatch(
  habit: Habit,
  currentLeaves: readonly { date: string; type: 'full' | 'minimal' }[],
  choice: { species: Habit['species']; fullLeafHue: number; minimalLeafHue: number; note?: string },
  currentSpecies: NonNullable<Habit['species']>,
  currentHues: readonly [number, number],
  lastLeafCivil: string,
): Partial<Habit> {
  const fullCount = currentLeaves.filter((l) => l.type === 'full').length;
  const id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `gen-${Date.now()}`;
  const nextGen = {
    id,
    species: currentSpecies,
    fullLeafHue: currentHues[0],
    minimalLeafHue: currentHues[1],
    completedDate: lastLeafCivil,
    completedAt: new Date().toISOString(),
    leafCount: currentLeaves.length,
    fullCount,
    minimalCount: currentLeaves.length - fullCount,
    note: choice.note,
  };
  return {
    generations: [...(habit.generations ?? []), nextGen],
    species: choice.species,
    fullLeafHue: choice.fullLeafHue,
    minimalLeafHue: choice.minimalLeafHue,
  };
}
