import { dailyLeaf, type Habit, type HabitLog } from "../schemas/habits.ts";

type History = { id: string; logs: readonly HabitLog[] };
type Patch = Partial<Pick<HabitLog, "date" | "leafType" | "note">>;

export function validLeafDate(date: string, today: string) {
  const time = Date.parse(date);
  return date <= today && Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === date;
}

function clearLeaf(log: HabitLog): HabitLog {
  const { leafType, note, pendingReview, slotId, ...rest } = log;
  return { ...rest, positiveCount: 0 };
}

function editLeaf(history: History, logId: string, patch?: Patch) {
  const source = history.logs.find(l => l.habitId === history.id && l.id === logId && dailyLeaf(l));
  if (!source) throw new Error("LEAF_NOT_FOUND");
  const date = patch?.date ?? source.date;
  const moving = date !== source.date;
  const own = history.logs.filter(l => l.habitId === history.id);
  if (moving && !validLeafDate(date, date)) throw new Error("INVALID_DATE");
  if (moving && own.some(l => l.date === date && dailyLeaf(l))) throw new Error("LEAF_EXISTS");

  // Keep setbacks on their original day, including legacy multi-record days.
  const destination = moving ? own.find(l => l.date === date) : undefined;
  const split = moving && (source.negativeCount > 0 || !!source.frictionNote);
  const target = destination ?? (split ? undefined : source);
  const next = history.logs.map(log => {
    if (log.habitId !== history.id) return log;
    if (patch && log === target) return {
      ...log, date, pendingReview: undefined, slotId: source.slotId, positiveCount: source.positiveCount,
      leafType: patch.leafType ?? dailyLeaf(source), note: (patch.note ?? source.note)?.trim() || undefined,
    };
    return log.date === source.date && dailyLeaf(log) ? clearLeaf(log) : log;
  });
  if (patch && !target) {
    let id = "leaf-" + date + "-" + history.id.slice(0, 96);
    let suffix = 0;
    while (history.logs.some(l => l.id === id)) id = id.slice(0, 112) + "-" + (++suffix);
    next.push({ ...source, id, date, pendingReview: undefined, negativeCount: 0, frictionNote: undefined,
      note: (patch.note ?? source.note)?.trim() || undefined, leafType: patch.leafType ?? dailyLeaf(source) });
  }
  return next.sort((a, b) => a.date.localeCompare(b.date));
}

export function updateHabitLeaf(history: History, logId: string, patch: Patch) {
  return editLeaf(history, logId, patch);
}

export function deleteHabitLeaf(history: History, logId: string) {
  return editLeaf(history, logId);
}

export const REBIRTH_LEAF_THRESHOLD = 30;
export const TREE_STAGES = [
  { id: "sprout", label: "Brote", start: 0 },
  { id: "sapling", label: "Retoño", start: 3 },
  { id: "young", label: "Árbol joven", start: 7 },
  { id: "lush", label: "Árbol firme", start: 14 },
  { id: "mature", label: "Consolidado", start: REBIRTH_LEAF_THRESHOLD },
] as const;

export function treeStageFor(count: number) {
  return TREE_STAGES.reduce<(typeof TREE_STAGES)[number]>((stage, next) => count >= next.start ? next : stage, TREE_STAGES[0]);
}

export function nextTreeMilestone(count: number) {
  const nextStage = TREE_STAGES.find((stage) => stage.start > count);
  if (nextStage) {
    return {
      kind: "stage" as const,
      target: nextStage.start,
      label: nextStage.label,
      remaining: nextStage.start - count,
    };
  }
  const nextFruitIdx = matureFruitCount(count);
  if (nextFruitIdx < 7) {
    const target = fruitMilestoneLeaves(nextFruitIdx);
    return {
      kind: "fruit" as const,
      target,
      label: `fruto ${nextFruitIdx + 1}`,
      remaining: Math.max(1, target - count),
    };
  }
  return null;
}

export function growthStage(count: number) {
  return treeStageFor(count).label;
}

export function growthPhase(total: number) {
  const phases = ["Brote", "Retoño", "Árbol joven", "Copa abierta", "Árbol firme", "Copa frondosa", "Consolidado", "Árbol veterano", "Árbol ancestral"];
  const index = [3, 7, 11, 15, 22, REBIRTH_LEAF_THRESHOLD, 45, 60].filter(n => total >= n).length;
  return { index, label: phases[index] };
}

type Day = Pick<HabitLog, "date" | "leafType" | "positiveCount">;

export function treeGrowth(
  habit: Pick<Habit, "schedule" | "daysOfWeek" | "generations" | "burnedLeaves">,
  logs: readonly Day[],
) {
  const cutoff = habit.generations?.at(-1)?.completedDate;
  const burned = new Set((habit.burnedLeaves ?? []).map((b) => b.burnedDate));
  const allDays = new Map<string, "minimal" | "full">();
  for (const log of logs) {
    if (cutoff && log.date <= cutoff) continue;
    const type = dailyLeaf(log);
    if (type && allDays.get(log.date) !== "full") allDays.set(log.date, type);
  }
  const days = new Map<string, "minimal" | "full">();
  for (const [date, type] of allDays) {
    if (!burned.has(date)) days.set(date, type);
  }
  const pending: string[] = [];
  const matured: string[] = [];
  let block = 0;
  let full = 0;
  for (const [date, type] of [...days].sort(([a], [b]) => a.localeCompare(b))) {
    if (type === "full") full++;
    const weekday = (new Date(date).getUTCDay() + 6) % 7;
    const rest = habit.schedule === "weekly" && habit.daysOfWeek?.length && !habit.daysOfWeek.includes(weekday);
    if (type === "minimal") pending.push(date);
    if (rest) continue;
    if (type === "minimal") block = 0;
    else if (++block === 3) {
      if (pending.length > matured.length) matured.push(pending[matured.length]);
      block = 0;
    }
  }
  const total = days.size;
  const structuralTotal = allDays.size;
  return {
    stage: growthStage(structuralTotal),
    phase: growthPhase(structuralTotal),
    structuralTotal,
    burnedCount: Math.max(0, structuralTotal - total),
    total,
    full,
    minimal: total - full,
    matured,
    maturedCount: matured.length,
    flowers: total >= 10 ? Math.min(7, Math.floor(full / 4)) : 0,
    fruits: matureFruitCount(structuralTotal),
  };
}

export function treeSeason(
  habit: Pick<Habit, "schedule" | "daysOfWeek" | "roots">,
  dates: readonly string[], today: string,
) {
  const active = [...new Set(dates.filter(date => date <= today))].sort();
  const workingCount = (habit.roots ?? []).filter(r => r.status === "working").length;
  const margin = Math.min(2, habit.roots?.length ?? 0) + Math.min(1, workingCount);
  const weekdays = habit.schedule === "weekly" ? new Set(habit.daysOfWeek) : new Set<number>();
  function elapsed(last?: string) {
    if (!last) return 0;
    const n = (Date.parse(today) - Date.parse(last)) / 86400000;
    if (!weekdays.size) return n;
    let due = Math.floor(n / 7) * weekdays.size;
    const day = (new Date(today).getUTCDay() + 6) % 7;
    for (let i = 0; i < n % 7; i++) if (weekdays.has((day + 7 - i) % 7)) due++;
    return due;
  }
  const autumnAt = 3 + margin;
  const dormantAt = 6 + margin;
  const missed = elapsed(active.at(-1));
  const state = missed >= dormantAt ? "dormant" : missed >= autumnAt ? "autumn" : "vibrant";
  const reawakening = active.at(-1) === today && elapsed(active.at(-2)) >= autumnAt;
  const dryness = active.length ? Math.min(1, Math.max(0, missed / dormantAt)) : 0;
  return { state, missed, reawakening, dryness, autumnAt, dormantAt, resilienceDays: margin } as const;
}

export const FIRST_FRUIT_LEAVES = 15;
export const FRUIT_INTERVAL_LEAVES = 5;
export const MAX_VISIBLE_CANOPY_LEAVES = REBIRTH_LEAF_THRESHOLD;

export function canSowNextGeneration(currentLeafCount: number): boolean {
  return currentLeafCount >= REBIRTH_LEAF_THRESHOLD;
}

export function matureFruitCount(currentLeafCount: number): number {
  if (currentLeafCount < FIRST_FRUIT_LEAVES) return 0;
  return Math.min(7, 1 + Math.floor((currentLeafCount - FIRST_FRUIT_LEAVES) / FRUIT_INTERVAL_LEAVES));
}

export function fruitMilestoneLeaves(fruitIndex: number): number {
  return FIRST_FRUIT_LEAVES + fruitIndex * FRUIT_INTERVAL_LEAVES;
}

/** Permanent living-soil richness (0..5) fed by post-maturity leaves and completed generations. */
export function soilRichnessLevel(currentLeafCount: number, completedGenerations: number): number {
  const fromGenerations = completedGenerations === 0 ? 0 : completedGenerations === 1 ? 2 : completedGenerations === 2 ? 4 : 5;
  const fromCurrent =
    currentLeafCount < FIRST_FRUIT_LEAVES
      ? 0
      : 1 + Math.floor((currentLeafCount - FIRST_FRUIT_LEAVES) / FRUIT_INTERVAL_LEAVES);
  return Math.min(5, Math.max(fromGenerations, fromCurrent) + (completedGenerations > 0 && currentLeafCount >= FIRST_FRUIT_LEAVES ? 1 : 0));
}

export function habitSpecies(habit: Pick<Habit, "id" | "species">) {
  const hash = Array.from(habit.id).reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 0);
  return habit.species ?? (["willow", "cherry", "olive", "oak", "cypress"] as const)[hash % 5];
}
