import { timingSchema, todoItemSchema } from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

export const TIMING_JSON_SCHEMA = {
  type: "object",
  description:
    "Fechas y/o repetición opcionales. Envía null para quitar fechas y repetición.",
  properties: {
    start: { type: "string", format: "date", description: "Fecha inicio YYYY-MM-DD." },
    until: { type: "string", format: "date", description: "Fecha límite o fin YYYY-MM-DD." },
    paused: { type: "boolean", description: "Pausa la serie repetitiva." },
    resumeOn: { type: "string", format: "date", description: "Fecha YYYY-MM-DD para reanudar tras saltar." },
    repeat: {
      type: "object",
      description: "Regla de repetición (interval, weekdays o quota).",
      properties: {
        kind: { type: "string", enum: ["interval", "weekdays", "quota"] },
        unit: { type: "string", enum: ["day", "week", "month"] },
        every: { type: "integer", minimum: 1 },
        anchor: { type: "string", format: "date" },
        days: { type: "array", items: { type: "integer", minimum: 0, maximum: 6 } },
        period: { type: "string", enum: ["week", "month"] },
        times: { type: "integer", minimum: 1 },
      },
    },
  },
};

const todosListArgs = z.object({
  bucket: z.enum(["today", "week", "someday"]).optional(),
  course: z.string().trim().min(1).max(100).optional(),
  onlyTasks: z.boolean().optional(),
  includeDone: z.boolean().optional(),
}).strict();

const todoCreateArgs = z.object({
  text: z.string().trim().min(1).max(280),
  bucket: z.enum(["today", "week", "someday"]).default("today"),
  note: z.string().max(240).optional(),
  course: z.string().trim().min(1).max(100).optional(),
  timing: timingSchema.nullable().optional(),
}).strict();

const todoUpdateArgs = z.object({
  id: z.string().min(1).max(128),
  text: z.string().trim().min(1).max(280).optional(),
  note: z.string().max(240).nullable().optional(),
  course: z.string().trim().min(1).max(100).nullable().optional(),
  bucket: z.enum(["today", "week", "someday"]).optional(),
  timing: timingSchema.nullable().optional(),
  done: z.boolean().optional(),
  delete: z.boolean().optional(),
}).strict();

export const TODO_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_todos_list",
    description:
      "Lista los pendientes y tareas de clase de LaifOS filtrando por bloque (today, week, someday), materia (course), solo tareas académicas (onlyTasks) y estado.",
    action: "read",
    entityType: "todo_item",
    inputSchema: {
      type: "object",
      properties: {
        bucket: { type: "string", enum: ["today", "week", "someday"] },
        course: { type: "string", description: "Busca por parte del nombre de la materia, sin distinguir mayúsculas." },
        onlyTasks: { type: "boolean", description: "Si true, devuelve solo tareas ligadas a alguna materia." },
        includeDone: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = todosListArgs.parse(rawArgs ?? {});
      const items = await repo.list("todo_item", todoItemSchema);
      const needle = args.course?.toLowerCase();
      const filtered = items
        .filter(i => !i.deletedAt && !i.data.deletedAt)
        .map((i) => i.data)
        .filter((t) => (args.bucket ? t.bucket === args.bucket : true))
        .filter((t) => (args.onlyTasks ? Boolean(t.course) : true))
        .filter((t) => (needle ? t.course?.toLowerCase().includes(needle) : true))
        .filter((t) => (args.includeDone ? true : !t.done));
      return { count: filtered.length, items: filtered };
    },
  },
  {
    name: "laifos_todo_create",
    description:
      "Crea un nuevo pendiente o tarea de universidad en LaifOS (puede incluir materia/course, fechas y regla de repetición en timing).",
    action: "write",
    destructive: false,
    idempotent: false,
    entityType: "todo_item",
    inputSchema: {
      type: "object",
      required: ["text"],
      properties: {
        text: { type: "string" },
        bucket: { type: "string", enum: ["today", "week", "someday"], default: "today" },
        note: { type: "string" },
        course: { type: "string", description: "Usa el título completo de la materia de laifos_university_get. Omite para pendientes personales." },
        timing: TIMING_JSON_SCHEMA,
      },
    },
    execute: async (repo, rawArgs) => {
      const args = todoCreateArgs.parse(rawArgs);
      const now = new Date().toISOString();
      const todo = {
        id: crypto.randomUUID(),
        text: args.text,
        ...(args.note ? { note: args.note } : {}),
        ...(args.course ? { course: args.course } : {}),
        ...(args.timing ? { timing: args.timing } : {}),
        done: false,
        bucket: args.bucket,
        createdAt: now,
        completedAt: null,
        updatedAt: now,
        deletedAt: null,
      };
      await repo.put("todo_item", todoItemSchema, todo, { baseVersion: 0, updatedAt: now });
      return { created: todo };
    },
  },
  {
    name: "laifos_todo_update",
    description:
      "Actualiza un pendiente o tarea existente (completar, editar texto, nota, materia/course, fechas/repetición en timing, bloque o borrar).",
    action: "write",
    entityType: "todo_item",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string" },
        text: { type: "string" },
        note: { type: "string", description: "Nota opcional; envía null para quitarla." },
        course: { type: "string", description: "Materia/clase ligada; envía null para desvincular." },
        bucket: { type: "string", enum: ["today", "week", "someday"] },
        timing: TIMING_JSON_SCHEMA,
        done: { type: "boolean" },
        delete: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = todoUpdateArgs.parse(rawArgs);
      const existing = await repo.get("todo_item", todoItemSchema, args.id);
      if (!existing || existing.deletedAt || existing.data.deletedAt) throw new Error("TODO_NOT_FOUND");
      const now = new Date().toISOString();
      const today = now.slice(0, 10);
      const nextTiming = args.timing === null ? undefined : (args.timing ?? existing.data.timing);
      const nextDone = args.done ?? existing.data.done;
      const repeating = Boolean(nextTiming?.repeat);
      let nextCompletions = existing.data.completions;
      if (args.done !== undefined && repeating && args.done !== existing.data.done) {
        const log = existing.data.completions ?? [];
        nextCompletions = args.done ? [...log, today] : log.slice(0, -1);
      }
      const deletedAt = args.delete ? now : null;
      const updated = {
        ...existing.data,
        text: args.text ?? existing.data.text,
        note: args.note === null ? undefined : (args.note ?? existing.data.note),
        course: args.course === null ? undefined : (args.course ?? existing.data.course),
        timing: nextTiming,
        completions: nextCompletions,
        bucket: args.bucket ?? existing.data.bucket,
        done: nextDone,
        completedAt: nextDone ? (existing.data.completedAt ?? now) : null,
        updatedAt: now,
        deletedAt,
      };
      await repo.put("todo_item", todoItemSchema, updated, {
        baseVersion: existing.version,
        updatedAt: now,
        deletedAt,
      });
      return { updated };
    },
  },
];
