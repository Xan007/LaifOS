import {
  applyPendingBurn,
  dailyLeaf,
  deleteHabitLeaf,
  evaluateWeeklyQuota,
  findPendingBurn,
  habitLogSchema,
  habitSchema,
  reconcileBurnedLeaves,
  shiftCivilDate,
  treeGrowth,
  updateHabitLeaf,
  validLeafDate,
  type Habit,
  type HabitLog,
  type HabitTrainingLink,
  type WeeklyQuotaStatus,
} from "@laifos/core";
import type { McpVaultRepo } from "../vault/mcp-repo.ts";

export function todayCivilDate(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/**
 * Allows +1 calendar day over UTC when `explicitToday` is omitted so local users
 * ahead of UTC aren't falsely rejected around midnight, while still blocking future dates.
 */
export function maxAllowedCivilDate(explicitToday?: string, now: Date = new Date()): string {
  if (explicitToday) return explicitToday;
  return shiftCivilDate(todayCivilDate(now), 1);
}

export function resolveWeeklyTargetPatch(
  weeklyTarget: number | undefined,
  existing: number | null | undefined,
): number | null | undefined {
  if (weeklyTarget === undefined) return existing;
  if (weeklyTarget === 0) return null;
  return weeklyTarget;
}

export function resolvePausedWeekPatch(
  pausedWeekStart: string | undefined,
  existing: string | null | undefined,
): string | null | undefined {
  if (pausedWeekStart === undefined) return existing;
  const trimmed = pausedWeekStart.trim();
  return trimmed === "" ? null : trimmed;
}

export interface LinkedTrainingPatchArgs {
  linkedTrainingMode?: "none" | "any" | "routine" | "cardio";
  linkedTemplateId?: string;
  linkedFamilyId?: string;
}

export function resolveLinkedTrainingPatch(
  args: LinkedTrainingPatchArgs,
  existing: HabitTrainingLink | null | undefined,
): HabitTrainingLink | null | undefined {
  const hasMode = args.linkedTrainingMode !== undefined;
  const hasTemplate = args.linkedTemplateId !== undefined;
  const hasFamily = args.linkedFamilyId !== undefined;
  if (!hasMode && !hasTemplate && !hasFamily) return existing;

  const mode = args.linkedTrainingMode ?? "routine";
  if (mode === "none") return null;
  if (mode === "any" || mode === "cardio") return { mode };

  const prevRoutine = existing?.mode === "routine" ? existing : undefined;
  const templateId = hasTemplate ? args.linkedTemplateId!.trim() || undefined : prevRoutine?.templateId;
  const familyId = hasFamily ? args.linkedFamilyId!.trim() || undefined : prevRoutine?.familyId;
  return {
    mode: "routine",
    ...(templateId ? { templateId } : {}),
    ...(familyId ? { familyId } : {}),
  };
}

export interface WeeklyQuotaSummary {
  target: number | null;
  completed: number;
  remaining: number;
  met: boolean;
  isWeekPaused: boolean;
  atRisk: boolean;
  warningEs: string | null;
  labelEs: string;
  shortLabelEs: string;
}

export function buildWeeklyQuotaSummary(quota: WeeklyQuotaStatus): WeeklyQuotaSummary {
  return {
    target: quota.target,
    completed: quota.completed,
    remaining: quota.remaining,
    met: quota.met,
    isWeekPaused: quota.isWeekPaused,
    atRisk: quota.atRisk,
    warningEs: quota.warningEs,
    labelEs: quota.labelEs,
    shortLabelEs: quota.shortLabelEs,
  };
}

export async function reconcileAndPersistHabitBurns(
  repo: McpVaultRepo,
  habitRec: { version: number; data: Habit },
  habitLogs: readonly HabitLog[],
  nowIso: string,
): Promise<{ habit: Habit; restoredBurns: number }> {
  const prevCount = habitRec.data.burnedLeaves?.length ?? 0;
  const reconciled = reconcileBurnedLeaves(habitRec.data, habitLogs);
  if (reconciled === habitRec.data.burnedLeaves) {
    return { habit: habitRec.data, restoredBurns: 0 };
  }
  const updated: Habit = { ...habitRec.data, burnedLeaves: reconciled, updatedAt: nowIso };
  await repo.put("habit", habitSchema, updated, { baseVersion: habitRec.version, updatedAt: nowIso });
  return { habit: updated, restoredBurns: Math.max(0, prevCount - (reconciled?.length ?? 0)) };
}

export interface HabitLogExecutionArgs {
  habitId: string;
  date?: string;
  today?: string;
  action: "record" | "edit" | "delete" | "evaluate_burn";
  logId?: string;
  newDate?: string;
  note?: string;
  kind: "positive" | "negative";
  leafType?: "full" | "minimal";
  frictionNote?: string;
}

export async function executeHabitLog(repo: McpVaultRepo, args: HabitLogExecutionArgs): Promise<unknown> {
  const habit = await repo.get("habit", habitSchema, args.habitId);
  if (!habit) throw new Error("HABIT_NOT_FOUND");
  const now = new Date().toISOString();
  const evalToday = args.today ?? todayCivilDate();
  const maxDate = maxAllowedCivilDate(args.today);
  const allLogs = await repo.list("habit_log", habitLogSchema);
  const logs = allLogs.map((l) => l.data).filter((l) => l.habitId === args.habitId);

  if (args.action === "evaluate_burn") {
    const refToday = args.today ?? args.date ?? todayCivilDate();
    if (!validLeafDate(refToday, refToday)) throw new Error("INVALID_DATE");
    const pending = findPendingBurn(habit.data, logs, refToday);
    let finalHabit = habit.data;
    let burnedEntry = null;
    if (pending) {
      const applied = applyPendingBurn(habit.data, pending, now);
      finalHabit = {
        ...habit.data,
        burnedLeaves: applied.burnedLeaves,
        lastQuotaCheckWeek: applied.lastQuotaCheckWeek,
        updatedAt: now,
      };
      burnedEntry = applied.entry;
      await repo.put("habit", habitSchema, finalHabit, { baseVersion: habit.version, updatedAt: now });
    }
    return {
      action: "evaluate_burn",
      habitId: finalHabit.id,
      habitName: finalHabit.name,
      burnedEntry,
      weeklyQuota: buildWeeklyQuotaSummary(evaluateWeeklyQuota(finalHabit, logs, refToday)),
      ...treeGrowth(finalHabit, logs),
    };
  }

  if (args.action !== "record") {
    const source = logs.find((l) => dailyLeaf(l) && (args.logId ? l.id === args.logId : l.date === args.date));
    if (!source) throw new Error("LEAF_NOT_FOUND");
    const history = { id: args.habitId, logs };
    const destination = args.newDate ?? (args.logId ? args.date : undefined) ?? source.date;
    if (args.action === "edit" && !validLeafDate(destination, maxDate)) throw new Error("INVALID_DATE");
    const next = args.action === "delete"
      ? deleteHabitLeaf(history, source.id)
      : updateHabitLeaf(history, source.id, {
          date: destination,
          leafType: args.leafType ?? dailyLeaf(source),
          note: args.note ?? source.note,
        });
    const before = new Set(logs);
    const changed = next.filter((l) => !before.has(l)).sort((a, b) => b.positiveCount - a.positiveCount);
    for (const log of changed) {
      const baseVersion = allLogs.find((l) => l.data.id === log.id)?.version ?? 0;
      await repo.put("habit_log", habitLogSchema, { ...log, updatedAt: now }, { baseVersion, updatedAt: now });
    }
    const { habit: finalHabit, restoredBurns } = await reconcileAndPersistHabitBurns(repo, habit, next, now);
    return {
      action: args.action,
      logId: source.id,
      ...treeGrowth(finalHabit, next),
      weeklyQuota: buildWeeklyQuotaSummary(evaluateWeeklyQuota(finalHabit, next, evalToday)),
      ...(restoredBurns > 0 ? { restoredBurns } : {}),
      log: args.action === "edit" ? { ...changed[0], updatedAt: now } : null,
    };
  }

  const date = args.date ?? evalToday;
  if (!validLeafDate(date, maxDate)) throw new Error("INVALID_DATE");
  const matches = allLogs.filter((l) => l.data.habitId === args.habitId && l.data.date === date);
  const existing = matches.find((l) => dailyLeaf(l.data)) ?? matches[0];
  const nextLog = existing
    ? {
        ...existing.data,
        positiveCount: Math.max(existing.data.positiveCount, Number(args.kind === "positive")),
        negativeCount: existing.data.negativeCount + (args.kind === "negative" ? 1 : 0),
        leafType: args.kind === "positive" ? (args.leafType ?? existing.data.leafType) : existing.data.leafType,
        note: args.kind === "positive" ? (args.note ?? existing.data.note) : existing.data.note,
        frictionNote: args.frictionNote ?? existing.data.frictionNote,
        updatedAt: now,
      }
    : {
        id: crypto.randomUUID(),
        note: args.kind === "positive" ? args.note : undefined,
        habitId: args.habitId,
        date,
        positiveCount: args.kind === "positive" ? 1 : 0,
        negativeCount: args.kind === "negative" ? 1 : 0,
        ...(args.leafType ? { leafType: args.leafType } : {}),
        ...(args.frictionNote ? { frictionNote: args.frictionNote } : {}),
        updatedAt: now,
      };

  await repo.put("habit_log", habitLogSchema, nextLog, { baseVersion: existing ? existing.version : 0, updatedAt: now });
  const nextHabitLogs = existing ? logs.map((l) => (l.id === existing.data.id ? nextLog : l)) : [...logs, nextLog];
  const { habit: finalHabit, restoredBurns } = await reconcileAndPersistHabitBurns(repo, habit, nextHabitLogs, now);
  return {
    habitName: finalHabit.name,
    log: nextLog,
    weeklyQuota: buildWeeklyQuotaSummary(evaluateWeeklyQuota(finalHabit, nextHabitLogs, evalToday)),
    ...(restoredBurns > 0 ? { restoredBurns } : {}),
    ...treeGrowth(finalHabit, nextHabitLogs),
  };
}
