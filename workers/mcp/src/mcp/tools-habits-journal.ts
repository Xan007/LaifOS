import { dailyLeaf, deleteHabitLeaf, updateHabitLeaf, treeGrowth, validLeafDate, habitLogSchema, habitSchema, type Habit } from "@laifos/core";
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
  species: habitSchema.shape.species,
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
  action: z.enum(["record", "edit", "delete"]).default("record"),
  logId: z.string().min(1).optional(),
  newDate: z.string().date().optional(),
  note: z.string().trim().max(240).regex(/^[^\r\n]*$/).optional(),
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
        days: { type: "integer", minimum: 1, maximum: 30, description: "Días recientes de registros (1-30, defecto 7)." },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = habitsListArgs.parse(rawArgs ?? {});
      const [habits, logs] = await Promise.all([
        repo.list("habit", habitSchema),
        repo.list("habit_log", habitLogSchema),
      ]);
      const cutoff = new Date(Date.now() - args.days * 86_400_000).toISOString().slice(0, 10);
      const recentLogs = logs.map((l) => l.data).filter((l) => l.date >= cutoff && (dailyLeaf(l) || l.negativeCount || l.frictionNote));
      const filteredHabits = habits
        .map((h) => h.data)
        .filter((h) => (args.includePaused ? true : !h.paused))
        .sort((a, b) => a.order - b.order);

      return {
        habits: filteredHabits.map((h) => ({
          ...h,
          ...treeGrowth(h, logs.filter(l => l.data.habitId === h.id).map(l => l.data)),
          logs: logs.map(l => l.data).filter(l => l.habitId === h.id && dailyLeaf(l))
            .sort((a,b) => b.date.localeCompare(a.date)),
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
        species: { type: "string", enum: habitSchema.shape.species.unwrap().options },
        minimalDefinition: { type: "string" },
        contextNote: { type: "string" },
        whyWant: { type: "array", items: { type: "string" }, maxItems: 3 },
        whyAvoid: { type: "array", items: { type: "string" }, maxItems: 3 },
        schedule: { type: "string", enum: ["free", "weekly"] },
        daysOfWeek: { type: "array", items: { type: "integer", minimum: 0, maximum: 6 } },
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
          species: args.species ?? existing.data.species,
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
        species: args.species,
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
        date: { type: "string", format: "date", description: "Fecha YYYY-MM-DD (defecto hoy)." },
        action: { type: "string", enum: ["record", "edit", "delete"] },
        logId: { type: "string", description: "Para editar o borrar, indica logId o la fecha original en date." },
        newDate: { type: "string", format: "date", description: "Fecha de destino YYYY-MM-DD para edit." },
        note: { type: "string", description: "Nota breve de hasta 240 caracteres." },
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
      const logs = allLogs.map(l => l.data).filter(l => l.habitId === args.habitId);
      if (args.action !== "record") {
        const source = logs.find(l => dailyLeaf(l) && (args.logId ? l.id === args.logId : l.date === args.date));
        if (!source) throw new Error("LEAF_NOT_FOUND");
        const history = { id: args.habitId, logs };
        const destination = args.newDate ?? (args.logId ? args.date : undefined) ?? source.date;
        if (args.action === "edit" && !validLeafDate(destination, todayCivilDate())) throw new Error("INVALID_DATE");
        const next = args.action === "delete" ? deleteHabitLeaf(history, source.id)
          : updateHabitLeaf(history, source.id, {
              date: destination, leafType: args.leafType ?? dailyLeaf(source), note: args.note ?? source.note,
            });
        const before = new Set(logs);
        const changed = next.filter(l => !before.has(l)).sort((a,b) => b.positiveCount - a.positiveCount);
        for (const log of changed) {
          const baseVersion = allLogs.find(l => l.data.id === log.id)?.version ?? 0;
          await repo.put("habit_log", habitLogSchema, { ...log, updatedAt: now }, { baseVersion, updatedAt: now });
        }
        return { action: args.action, logId: source.id, ...treeGrowth(habit.data, next),
          log: args.action === "edit" ? { ...changed[0], updatedAt: now } : null };
      }
      if (!validLeafDate(date, todayCivilDate())) throw new Error("INVALID_DATE");
      const matches = allLogs.filter(l => l.data.habitId === args.habitId && l.data.date === date);
      const existing = matches.find(l => dailyLeaf(l.data)) ?? matches[0];

      const nextLog = existing
        ? {
            ...existing.data,
            positiveCount: Math.max(existing.data.positiveCount, Number(args.kind === "positive")),
            negativeCount: existing.data.negativeCount + (args.kind === "negative" ? 1 : 0),
            leafType: args.kind === "positive" ? args.leafType ?? existing.data.leafType : existing.data.leafType,
            note: args.kind === "positive" ? args.note ?? existing.data.note : existing.data.note,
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

      await repo.put("habit_log", habitLogSchema, nextLog, {
        baseVersion: existing ? existing.version : 0,
        updatedAt: now,
      });
      return { habitName: habit.data.name, log: nextLog };
    },
  },
  ...JOURNAL_TOOLS,
];
