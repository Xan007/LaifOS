import { todoItemSchema } from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

const todosListArgs = z.object({
  bucket: z.enum(["today", "week", "someday"]).optional(),
  includeDone: z.boolean().optional(),
});

const todoCreateArgs = z.object({
  text: z.string().trim().min(1).max(280),
  bucket: z.enum(["today", "week", "someday"]).default("today"),
  note: z.string().max(240).optional(),
});

const todoUpdateArgs = z.object({
  id: z.string().min(1).max(128),
  text: z.string().trim().min(1).max(280).optional(),
  note: z.string().max(240).nullable().optional(),
  bucket: z.enum(["today", "week", "someday"]).optional(),
  done: z.boolean().optional(),
  delete: z.boolean().optional(),
});

export const TODO_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_todos_list",
    description: "Lista los pendientes de LaifOS filtrando por bloque (today, week, someday) y estado.",
    action: "read",
    entityType: "todo_item",
    inputSchema: {
      type: "object",
      properties: {
        bucket: { type: "string", enum: ["today", "week", "someday"] },
        includeDone: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = todosListArgs.parse(rawArgs ?? {});
      const items = await repo.list("todo_item", todoItemSchema);
      const filtered = items
        .map((i) => i.data)
        .filter((t) => (args.bucket ? t.bucket === args.bucket : true))
        .filter((t) => (args.includeDone ? true : !t.done));
      return { count: filtered.length, items: filtered };
    },
  },
  {
    name: "laifos_todo_create",
    description: "Crea un nuevo pendiente en LaifOS (today, week o someday).",
    action: "write",
    entityType: "todo_item",
    inputSchema: {
      type: "object",
      required: ["text"],
      properties: {
        text: { type: "string" },
        bucket: { type: "string", enum: ["today", "week", "someday"], default: "today" },
        note: { type: "string" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = todoCreateArgs.parse(rawArgs);
      const now = new Date().toISOString();
      const todo = {
        id: crypto.randomUUID(),
        text: args.text,
        ...(args.note ? { note: args.note } : {}),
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
    description: "Actualiza un pendiente existente (completar, editar texto/nota/bloque o borrar).",
    action: "write",
    entityType: "todo_item",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string" },
        text: { type: "string" },
        note: { type: ["string", "null"] },
        bucket: { type: "string", enum: ["today", "week", "someday"] },
        done: { type: "boolean" },
        delete: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = todoUpdateArgs.parse(rawArgs);
      const existing = await repo.get("todo_item", todoItemSchema, args.id);
      if (!existing) throw new Error("TODO_NOT_FOUND");
      const now = new Date().toISOString();
      const nextDone = args.done ?? existing.data.done;
      const deletedAt = args.delete ? now : null;
      const updated = {
        ...existing.data,
        text: args.text ?? existing.data.text,
        note: args.note === null ? undefined : (args.note ?? existing.data.note),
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
