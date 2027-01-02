import {
  dailyLeaf,
  describeTrainingLinkEs,
  evaluateWeeklyQuota,
  findPendingBurn,
  habitLogSchema,
  habitSchema,
  treeGrowth,
  workoutTemplateSchema,
  type Habit,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";
import {
  buildWeeklyQuotaSummary,
  executeHabitLog,
  resolveLinkedTrainingPatch,
  resolvePausedWeekPatch,
  resolveWeeklyTargetPatch,
  todayCivilDate,
} from "./tools-habits-helpers.ts";
import { JOURNAL_TOOLS } from "./tools-journal.ts";

const civilDateRe = /^\d{4}-\d{2}-\d{2}$/;

const habitsListArgs = z.object({
  includePaused: z.boolean().optional(),
  days: z.number().int().min(1).max(30).default(7),
  date: z.string().regex(civilDateRe).optional(),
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
  weeklyTarget: z.number().int().min(0).max(7).optional(),
  pausedWeekStart: z.union([z.literal(""), z.string().regex(civilDateRe)]).optional(),
  linkedTrainingMode: z.enum(["none", "any", "routine", "cardio"]).optional(),
  linkedTemplateId: z.string().trim().max(128).optional(),
  linkedFamilyId: z.string().trim().max(128).optional(),
  pinnedToToday: z.boolean().optional(),
  paused: z.boolean().optional(),
  delete: z.boolean().optional(),
});

const habitLogArgs = z.object({
  habitId: z.string().min(1).max(128),
  date: z.string().regex(civilDateRe).optional(),
  today: z.string().regex(civilDateRe).optional(),
  action: z.enum(["record", "edit", "delete", "evaluate_burn"]).default("record"),
  logId: z.string().min(1).optional(),
  newDate: z.string().regex(civilDateRe).optional(),
  note: z.string().trim().max(240).regex(/^[^\r\n]*$/).optional(),
  kind: z.enum(["positive", "negative"]).default("positive"),
  leafType: z.enum(["full", "minimal"]).optional(),
  frictionNote: z.string().max(1000).optional(),
});

export const HABIT_AND_JOURNAL_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_habits_list",
    description: "Lista los hábitos de LaifOS con crecimiento del árbol, cuota semanal, hojas quemadas/pendientes, vínculo con Entreno y registros recientes.",
    action: "read",
    entityType: "habit",
    inputSchema: {
      type: "object",
      properties: {
        includePaused: { type: "boolean" },
        days: { type: "integer", minimum: 1, maximum: 30, description: "Días recientes de registros (1-30, defecto 7)." },
        date: { type: "string", format: "date", description: "Fecha civil de referencia YYYY-MM-DD (defecto hoy)." },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = habitsListArgs.parse(rawArgs ?? {});
      const today = args.date ?? todayCivilDate();
      const [habits, logs, templates] = await Promise.all([
        repo.list("habit", habitSchema),
        repo.list("habit_log", habitLogSchema),
        repo.list("training_template", workoutTemplateSchema),
      ]);
      const allLogs = logs.map((l) => l.data);
      const templateList = templates.map((t) => t.data);
      const cutoff = new Date(Date.now() - args.days * 86_400_000).toISOString().slice(0, 10);
      const recentLogs = allLogs.filter((l) => l.date >= cutoff && (dailyLeaf(l) || l.negativeCount || l.frictionNote));
      const filteredHabits = habits
        .map((h) => h.data)
        .filter((h) => (args.includePaused ? true : !h.paused))
        .sort((a, b) => a.order - b.order);

      return {
        habits: filteredHabits.map((h) => {
          const habitLogs = allLogs.filter((l) => l.habitId === h.id);
          const quota = evaluateWeeklyQuota(h, habitLogs, today);
          return {
            ...h,
            ...treeGrowth(h, habitLogs),
            weeklyQuota: buildWeeklyQuotaSummary(quota),
            burnedLeaves: h.burnedLeaves ?? [],
            pendingBurn: findPendingBurn(h, habitLogs, today),
            linkedTraining: h.linkedTraining ?? null,
            linkedTrainingLabel: describeTrainingLinkEs(h.linkedTraining, templateList),
            logs: habitLogs.filter((l) => dailyLeaf(l)).sort((a, b) => b.date.localeCompare(a.date)),
            recentLogs: recentLogs.filter((l) => l.habitId === h.id).sort((a, b) => b.date.localeCompare(a.date)),
          };
        }),
      };
    },
  },
  {
    name: "laifos_habit_upsert",
    description: "Crea un hábito nuevo o edita/pausa/borra uno existente en LaifOS, incluyendo meta semanal (weeklyTarget), pausa semanal (pausedWeekStart) y vínculo con Entreno.",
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
        weeklyTarget: { type: "integer", minimum: 0, maximum: 7, description: "Días mínimos por semana (1-7). Envía 0 para ritmo libre." },
        pausedWeekStart: { type: "string", description: "Lunes YYYY-MM-DD de la semana pausada, o \"\" para quitar la pausa." },
        linkedTrainingMode: { type: "string", enum: ["none", "any", "routine", "cardio"], description: "Vínculo automático con Entreno: none, any, routine o cardio." },
        linkedTemplateId: { type: "string", description: "ID de rutina específica cuando linkedTrainingMode='routine'." },
        linkedFamilyId: { type: "string", description: "ID de familia de variantes cuando linkedTrainingMode='routine'." },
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
          weeklyTarget: resolveWeeklyTargetPatch(args.weeklyTarget, existing.data.weeklyTarget),
          pausedWeekStart: resolvePausedWeekPatch(args.pausedWeekStart, existing.data.pausedWeekStart),
          linkedTraining: resolveLinkedTrainingPatch(args, existing.data.linkedTraining),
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
      const weeklyTarget = resolveWeeklyTargetPatch(args.weeklyTarget, undefined);
      const pausedWeekStart = resolvePausedWeekPatch(args.pausedWeekStart, undefined);
      const linkedTraining = resolveLinkedTrainingPatch(args, undefined);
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
        ...(weeklyTarget !== undefined ? { weeklyTarget } : {}),
        ...(pausedWeekStart !== undefined ? { pausedWeekStart } : {}),
        ...(linkedTraining !== undefined ? { linkedTraining } : {}),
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
    description: "Registra, edita o borra hojas de un hábito en cualquier fecha pasada o actual (YYYY-MM-DD), reconcilia hojas quemadas si se cumple la cuota retroactivamente, y permite evaluar cierres semanales (action='evaluate_burn').",
    action: "write",
    entityType: "habit_log",
    inputSchema: {
      type: "object",
      required: ["habitId"],
      properties: {
        habitId: { type: "string" },
        date: { type: "string", format: "date", description: "Fecha civil YYYY-MM-DD (acepta fechas pasadas; defecto hoy)." },
        today: { type: "string", format: "date", description: "Fecha civil local de hoy YYYY-MM-DD para validar rango o evaluar cuota semanal." },
        action: { type: "string", enum: ["record", "edit", "delete", "evaluate_burn"] },
        logId: { type: "string", description: "Para editar o borrar, indica logId o la fecha original en date." },
        newDate: { type: "string", format: "date", description: "Fecha de destino YYYY-MM-DD para edit." },
        note: { type: "string", description: "Nota breve de hasta 240 caracteres." },
        kind: { type: "string", enum: ["positive", "negative"], default: "positive" },
        leafType: { type: "string", enum: ["full", "minimal"] },
        frictionNote: { type: "string" },
      },
    },
    execute: async (repo, rawArgs) => executeHabitLog(repo, habitLogArgs.parse(rawArgs)),
  },
  ...JOURNAL_TOOLS,
];
