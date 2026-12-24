import { habitLogSchema, habitSchema, type Habit } from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";
import { JOURNAL_TOOLS } from "./tools-journal.ts";

function todayCivilDate(): string {
  return new Date().toISOString().slice(0, 10);
}

const habitsListArgs = z.object({
  includePaused: z.boolean().optional(),
  days: z.number().int().min(1).max(30).default(7),
});

const habitUpsertArgs = z.object({
  id: z.string().min(1).max(128).optional(),
  name: z.string().trim().min(1).max(160).optional(),
  type: z.enum(["positive", "negative", "dual"]).optional(),
  successDefinition: z.string().max(240).optional(),
  minimalDefinition: z.string().max(240).optional(),
  contextNote: z.string().max(400).optional(),
  whyWant: z.array(z.string().trim().min(1).max(160)).max(3).optional(),
  whyAvoid: z.array(z.string().trim().min(1).max(160)).max(3).optional(),
  schedule: z.enum(["free", "weekly"]).optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  pinnedToToday: z.boolean().optional(),
  paused: z.boolean().optional(),
  delete: z.boolean().optional(),
});

const habitLogArgs = z.object({
  habitId: z.string().min(1).max(128),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  kind: z.enum(["positive", "negative"]).default("positive"),
  leafType: z.enum(["full", "minimal"]).optional(),
  frictionNote: z.string().max(1000).optional(),
});

export const HABIT_AND_JOURNAL_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_habits_list",
    description: "Lista los hábitos de LaifOS junto con sus registros recientes.",
    action: "read",
    entityType: "habit",
    inputSchema: {
      type: "object",
      properties: {
        includePaused: { type: "boolean" },
        days: { type: "number", description: "Días recientes de registros (1-30, defecto 7)." },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = habitsListArgs.parse(rawArgs ?? {});
      const [habits, logs] = await Promise.all([
        repo.list("habit", habitSchema),
        repo.list("habit_log", habitLogSchema),
      ]);
      const cutoff = new Date(Date.now() - args.days * 86_400_000).toISOString().slice(0, 10);
      const recentLogs = logs.map((l) => l.data).filter((l) => l.date >= cutoff);
      const filteredHabits = habits
        .map((h) => h.data)
        .filter((h) => (args.includePaused ? true : !h.paused))
        .sort((a, b) => a.order - b.order);

      return {
        habits: filteredHabits.map((h) => ({
          ...h,
          recentLogs: recentLogs.filter((l) => l.habitId === h.id).sort((a, b) => b.date.localeCompare(a.date)),
        })),
      };
    },
  },
  {
    name: "laifos_habit_upsert",
    description: "Crea un hábito nuevo o edita/pausa/borra uno existente en LaifOS.",
    action: "write",
    entityType: "habit",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Si se omite, crea un hábito nuevo." },
        name: { type: "string" },
        type: { type: "string", enum: ["positive", "negative", "dual"] },
        successDefinition: { type: "string" },
        minimalDefinition: { type: "string" },
        contextNote: { type: "string" },
        whyWant: { type: "array", items: { type: "string" }, maxItems: 3 },
        whyAvoid: { type: "array", items: { type: "string" }, maxItems: 3 },
        schedule: { type: "string", enum: ["free", "weekly"] },
        daysOfWeek: { type: "array", items: { type: "number" } },
        pinnedToToday: { type: "boolean" },
        paused: { type: "boolean" },
        delete: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = habitUpsertArgs.parse(rawArgs);
      const now = new Date().toISOString();
      if (args.id) {
        const existing = await repo.get("habit", habitSchema, args.id);
        if (!existing) throw new Error("HABIT_NOT_FOUND");
        const deletedAt = args.delete ? now : null;
        const updated: Habit = {
          ...existing.data,
          name: args.name ?? existing.data.name,
          type: args.type ?? existing.data.type,
          successDefinition: args.successDefinition ?? existing.data.successDefinition,
          minimalDefinition: args.minimalDefinition ?? existing.data.minimalDefinition,
          contextNote: args.contextNote ?? existing.data.contextNote,
          whyWant: args.whyWant ?? existing.data.whyWant,
          whyAvoid: args.whyAvoid ?? existing.data.whyAvoid,
          schedule: args.schedule ?? existing.data.schedule,
          daysOfWeek: args.daysOfWeek ?? existing.data.daysOfWeek,
          pinnedToToday: args.pinnedToToday ?? existing.data.pinnedToToday,
          paused: args.paused ?? existing.data.paused,
          updatedAt: now,
          deletedAt,
        };
        await repo.put("habit", habitSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
        return { updated };
      }
      if (!args.name) throw new Error("NAME_REQUIRED");
      const all = await repo.list("habit", habitSchema);
      const created: Habit = {
        id: crypto.randomUUID(),
        name: args.name,
        type: args.type ?? "positive",
        ...(args.successDefinition ? { successDefinition: args.successDefinition } : {}),
        ...(args.minimalDefinition ? { minimalDefinition: args.minimalDefinition } : {}),
        ...(args.contextNote ? { contextNote: args.contextNote } : {}),
        ...(args.whyWant ? { whyWant: args.whyWant } : {}),
        ...(args.whyAvoid ? { whyAvoid: args.whyAvoid } : {}),
        schedule: args.schedule ?? "free",
        ...(args.daysOfWeek ? { daysOfWeek: args.daysOfWeek } : {}),
        pinnedToToday: args.pinnedToToday ?? true,
        paused: args.paused ?? false,
        order: all.length,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await repo.put("habit", habitSchema, created, { baseVersion: 0, updatedAt: now });
      return { created };
    },
  },
  {
    name: "laifos_habit_log",
    description: "Registra un avance (+) o tropiezo suave (-) en un hábito para una fecha YYYY-MM-DD (defecto hoy).",
    action: "write",
    entityType: "habit_log",
    inputSchema: {
      type: "object",
      required: ["habitId"],
      properties: {
        habitId: { type: "string" },
        date: { type: "string" },
        kind: { type: "string", enum: ["positive", "negative"], default: "positive" },
        leafType: { type: "string", enum: ["full", "minimal"] },
        frictionNote: { type: "string" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = habitLogArgs.parse(rawArgs);
      const habit = await repo.get("habit", habitSchema, args.habitId);
      if (!habit) throw new Error("HABIT_NOT_FOUND");
      const date = args.date ?? todayCivilDate();
      const now = new Date().toISOString();

      const allLogs = await repo.list("habit_log", habitLogSchema);
      const existing = allLogs.find((l) => l.data.habitId === args.habitId && l.data.date === date);

      const nextLog = existing
        ? {
            ...existing.data,
            positiveCount: existing.data.positiveCount + (args.kind === "positive" ? 1 : 0),
            negativeCount: existing.data.negativeCount + (args.kind === "negative" ? 1 : 0),
            leafType: args.leafType ?? existing.data.leafType,
            frictionNote: args.frictionNote ?? existing.data.frictionNote,
            updatedAt: now,
          }
        : {
            id: crypto.randomUUID(),
            habitId: args.habitId,
            date,
            positiveCount: args.kind === "positive" ? 1 : 0,
            negativeCount: args.kind === "negative" ? 1 : 0,
            ...(args.leafType ? { leafType: args.leafType } : {}),
            ...(args.frictionNote ? { frictionNote: args.frictionNote } : {}),
            updatedAt: now,
          };

      await repo.put("habit_log", habitLogSchema, nextLog, {
        baseVersion: existing ? existing.version : 0,
        updatedAt: now,
      });
      return { habitName: habit.data.name, log: nextLog };
    },
  },
  ...JOURNAL_TOOLS,
];
