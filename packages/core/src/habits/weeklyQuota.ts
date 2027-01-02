import { dailyLeaf, type Habit, type HabitBurnedLeaf, type HabitLog } from "../schemas/habits.ts";

const DAY_MS = 86_400_000;

export type QuotaHabitInput = Pick<
  Habit,
  "schedule" | "daysOfWeek" | "timing" | "weeklyTarget" | "paused" | "pausedWeekStart" | "burnedLeaves" | "lastQuotaCheckWeek" | "generations"
> & { createdAt?: string };

export type QuotaLogInput = Pick<HabitLog, "date" | "leafType" | "positiveCount">;

export interface WeekBounds {
  weekStart: string;
  weekEnd: string;
  prevWeekStart: string;
  prevWeekEnd: string;
  /** 0 = Monday .. 6 = Sunday; daysLeft includes today (Mon=7 .. Sun=1). */
  dayOfWeek: number;
  daysLeft: number;
}

export interface WeeklyQuotaStatus {
  target: number | null;
  completed: number;
  full: number;
  minimal: number;
  remaining: number;
  met: boolean;
  isWeekPaused: boolean;
  atRisk: boolean;
  warningEs: string | null;
  labelEs: string;
  shortLabelEs: string;
  weekStart: string;
  weekEnd: string;
  daysLeft: number;
  weekDates: string[];
  burnedCount: number;
  latestBurn: HabitBurnedLeaf | null;
}

export interface PendingBurnEvent {
  weekStart: string;
  weekEnd: string;
  completed: number;
  target: number;
  burnedDate: string;
  reason: string;
}

export function shiftCivilDate(civil: string, deltaDays: number): string {
  const ms = Date.parse(`${civil}T00:00:00Z`);
  return Number.isFinite(ms) ? new Date(ms + deltaDays * DAY_MS).toISOString().slice(0, 10) : civil;
}

export function getWeekBounds(todayCivil: string): WeekBounds {
  const ms = Date.parse(`${todayCivil}T00:00:00Z`);
  const dayOfWeek = Number.isFinite(ms) ? (new Date(ms).getUTCDay() + 6) % 7 : 0;
  const weekStart = shiftCivilDate(todayCivil, -dayOfWeek);
  return {
    weekStart,
    weekEnd: shiftCivilDate(weekStart, 6),
    prevWeekStart: shiftCivilDate(weekStart, -7),
    prevWeekEnd: shiftCivilDate(weekStart, -1),
    dayOfWeek,
    daysLeft: 7 - dayOfWeek,
  };
}

export function resolveWeeklyTarget(
  habit: Pick<Habit, "weeklyTarget" | "schedule" | "daysOfWeek" | "timing">,
): number | null {
  if (habit.weeklyTarget === null) return null;
  if (typeof habit.weeklyTarget === "number" && habit.weeklyTarget >= 1 && habit.weeklyTarget <= 7) {
    return Math.round(habit.weeklyTarget);
  }
  if (habit.timing?.repeat?.kind === "quota" && habit.timing.repeat.times >= 1) {
    return Math.min(7, Math.round(habit.timing.repeat.times));
  }
  if (habit.timing?.repeat?.kind === "interval" && habit.timing.repeat.every === 1 && habit.timing.repeat.unit === "day") {
    return 7;
  }
  if (habit.schedule === "weekly" && habit.daysOfWeek?.length) {
    return Math.min(7, habit.daysOfWeek.length);
  }
  return null;
}

function collectCurrentGenDayMap(
  habit: Pick<Habit, "generations">,
  logs: readonly QuotaLogInput[],
  maxDate?: string,
): Map<string, "full" | "minimal"> {
  const cutoff = habit.generations?.at(-1)?.completedDate;
  const map = new Map<string, "full" | "minimal">();
  for (const log of logs) {
    if (cutoff && log.date <= cutoff) continue;
    if (maxDate && log.date > maxDate) continue;
    const kind = dailyLeaf(log);
    if (kind && map.get(log.date) !== "full") map.set(log.date, kind);
  }
  return map;
}

export function burnedDatesSet(habit: Pick<Habit, "burnedLeaves">): Set<string> {
  return new Set((habit.burnedLeaves ?? []).map((b) => b.burnedDate));
}

export function activeUnburnedLeafDates(
  habit: Pick<Habit, "generations" | "burnedLeaves">,
  logs: readonly QuotaLogInput[],
): string[] {
  const burned = burnedDatesSet(habit);
  const days = collectCurrentGenDayMap(habit, logs);
  return [...days.keys()].filter((d) => !burned.has(d)).sort();
}

export function evaluateWeeklyQuota(
  habit: QuotaHabitInput,
  logs: readonly QuotaLogInput[],
  todayCivil: string,
): WeeklyQuotaStatus {
  const bounds = getWeekBounds(todayCivil);
  const target = resolveWeeklyTarget(habit);
  const isWeekPaused = Boolean(habit.paused || habit.pausedWeekStart === bounds.weekStart);

  // Weekly count includes all positive leaves logged within the current Mon..Sun week (up to today).
  const weekMap = new Map<string, "full" | "minimal">();
  for (const log of logs) {
    if (log.date < bounds.weekStart || log.date > bounds.weekEnd || log.date > todayCivil) continue;
    const kind = dailyLeaf(log);
    if (kind && weekMap.get(log.date) !== "full") weekMap.set(log.date, kind);
  }

  let full = 0;
  let minimal = 0;
  for (const kind of weekMap.values()) {
    if (kind === "full") full += 1;
    else minimal += 1;
  }
  const completed = weekMap.size;
  const remaining = target === null ? 0 : Math.max(0, target - completed);
  const met = target !== null && completed >= target;

  const atRisk = Boolean(
    target !== null &&
      !isWeekPaused &&
      remaining > 0 &&
      (bounds.daysLeft <= 3 || bounds.daysLeft <= remaining),
  );

  let warningEs: string | null = null;
  if (atRisk && target !== null) {
    if (remaining === 1) {
      warningEs =
        bounds.daysLeft === 1
          ? "Falta 1 hoja hoy para cerrar tu semana y proteger tu árbol"
          : "Falta 1 hoja antes del domingo para proteger tu árbol";
    } else if (remaining <= bounds.daysLeft) {
      warningEs = `Faltan ${remaining} hojas antes del domingo para proteger tu árbol`;
    } else {
      warningEs = `Llevas ${completed} de ${target} esta semana. Aún puedes sumar una hoja o pausar esta semana.`;
    }
  }

  const labelEs = isWeekPaused
    ? "Semana en pausa"
    : target === null
      ? completed === 0
        ? "Ritmo libre"
        : `${completed} ${completed === 1 ? "hoja" : "hojas"} esta semana`
      : met
        ? `Meta semanal lista (${completed} de ${target})`
        : `${completed} de ${target} esta semana`;

  const shortLabelEs = isWeekPaused
    ? "En pausa"
    : target === null
      ? `${completed} esta semana`
      : `${completed}/${target} esta semana`;

  const burned = habit.burnedLeaves ?? [];
  const latestBurn = burned.length > 0 ? burned[burned.length - 1]! : null;

  return {
    target,
    completed,
    full,
    minimal,
    remaining,
    met,
    isWeekPaused,
    atRisk,
    warningEs,
    labelEs,
    shortLabelEs,
    weekStart: bounds.weekStart,
    weekEnd: bounds.weekEnd,
    daysLeft: bounds.daysLeft,
    weekDates: [...weekMap.keys()].sort(),
    burnedCount: burned.length,
    latestBurn,
  };
}

/**
 * Evaluates whether the immediately preceding closed week missed its weekly quota.
 * Fair ADHD-calibrated rules:
 * - Never triggers on paused habits, paused weeks, free-rhythm habits, or grace first week.
 * - Burns at most 1 oldest unburned leaf from the current generation (never harms trunk/stages).
 */
export function findPendingBurn(
  habit: QuotaHabitInput,
  logs: readonly QuotaLogInput[],
  todayCivil: string,
): PendingBurnEvent | null {
  if (habit.paused) return null;
  const target = resolveWeeklyTarget(habit);
  if (target === null) return null;

  const bounds = getWeekBounds(todayCivil);
  const { prevWeekStart, prevWeekEnd } = bounds;

  if (habit.pausedWeekStart === prevWeekStart) return null;
  if (habit.lastQuotaCheckWeek && habit.lastQuotaCheckWeek >= prevWeekStart) return null;
  if ((habit.burnedLeaves ?? []).some((b) => b.weekStart === prevWeekStart)) return null;

  // First-week grace: only evaluate closed weeks after the habit existed before the week started.
  const createdCivil = habit.createdAt ? habit.createdAt.slice(0, 10) : undefined;
  if (createdCivil && createdCivil > prevWeekStart) return null;

  const prevWeekDays = new Set<string>();
  for (const log of logs) {
    if (log.date < prevWeekStart || log.date > prevWeekEnd) continue;
    if (dailyLeaf(log)) prevWeekDays.add(log.date);
  }
  if (prevWeekDays.size >= target) return null;

  // Only burn an existing unburned leaf from the current generation logged on or before prevWeekEnd.
  const burned = burnedDatesSet(habit);
  const currentGenDays = collectCurrentGenDayMap(habit, logs, prevWeekEnd);
  const candidates = [...currentGenDays.keys()].filter((d) => !burned.has(d)).sort();
  if (candidates.length === 0) return null;

  const burnedDate = candidates[0]!;
  return {
    weekStart: prevWeekStart,
    weekEnd: prevWeekEnd,
    completed: prevWeekDays.size,
    target,
    burnedDate,
    reason: `Cerró la semana sin completar (${prevWeekDays.size} de ${target}): cayó 1 hoja vieja. Tu árbol sigue firme.`,
  };
}

export function applyPendingBurn(
  habit: Pick<Habit, "burnedLeaves" | "lastQuotaCheckWeek">,
  pending: PendingBurnEvent,
  nowIso: string = new Date().toISOString(),
): { burnedLeaves: HabitBurnedLeaf[]; lastQuotaCheckWeek: string; entry: HabitBurnedLeaf } {
  const entry: HabitBurnedLeaf = {
    id: `burn-${pending.weekStart}-${pending.burnedDate}`,
    weekStart: pending.weekStart,
    burnedDate: pending.burnedDate,
    burnedAt: nowIso,
    completed: pending.completed,
    target: pending.target,
    reason: pending.reason,
  };
  const existing = (habit.burnedLeaves ?? []).filter((b) => b.weekStart !== pending.weekStart);
  return { burnedLeaves: [...existing, entry].slice(-60), lastQuotaCheckWeek: pending.weekStart, entry };
}

/** Restores a burned leaf if retroactive past-date leaves now satisfy that week's quota. */
export function reconcileBurnedLeaves(
  habit: QuotaHabitInput,
  logs: readonly QuotaLogInput[],
): HabitBurnedLeaf[] | undefined {
  const existing = habit.burnedLeaves;
  if (!existing?.length) return existing;
  const target = resolveWeeklyTarget(habit);
  const filtered = existing.filter((burn) => {
    const end = shiftCivilDate(burn.weekStart, 6);
    const days = new Set<string>();
    for (const log of logs) {
      if (log.date >= burn.weekStart && log.date <= end && dailyLeaf(log)) days.add(log.date);
    }
    return days.size < (target ?? burn.target);
  });
  return filtered.length === existing.length ? existing : filtered;
}
