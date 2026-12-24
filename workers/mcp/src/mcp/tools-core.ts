import {
  boundarySchema,
  habitLogSchema,
  habitSchema,
  journalEntrySchema,
  phraseSchema,
  planSchema,
  shoppingListSchema,
  thoughtSchema,
  todoItemSchema,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

function todayCivilDate(): string {
  return new Date().toISOString().slice(0, 10);
}

const getTodayArgs = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

const searchArgs = z.object({
  query: z.string().trim().min(1).max(120),
  limit: z.number().int().min(1).max(40).default(15),
});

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

export const CORE_OVERVIEW_AND_TODO_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_get_today",
    description:
      "Panorama completo de LaifOS en una sola llamada: pendientes activos, hábitos del día, planes activos, últimas entradas del diario, pensamientos fijados, resumen de compras y tus frases/límites base.",
    action: "read",
    entityType: "today_snapshot",
    inputSchema: {
      type: "object",
      properties: {
        date: { type: "string", description: "Fecha civil YYYY-MM-DD (defecto hoy UTC)." },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = getTodayArgs.parse(rawArgs ?? {});
      const date = args.date ?? todayCivilDate();
      const [todos, habits, logs, entries, plans, thoughts, shoppingLists, phrases, boundaries] =
        await Promise.all([
          repo.list("todo_item", todoItemSchema),
          repo.list("habit", habitSchema),
          repo.list("habit_log", habitLogSchema),
          repo.list("journal_entry", journalEntrySchema),
          repo.list("plan", planSchema),
          repo.list("thought", thoughtSchema),
          repo.list("shopping_list", shoppingListSchema),
          repo.list("phrase", phraseSchema),
          repo.list("boundary", boundarySchema),
        ]);

      const todayLogs = new Map(
        logs.map((l) => l.data).filter((l) => l.date === date).map((l) => [l.habitId, l]),
      );
      const activeTodos = todos.map((t) => t.data).filter((t) => !t.done);
      const activeList = shoppingLists[0]?.data;

      return {
        date,
        todos: {
          today: activeTodos.filter((t) => t.bucket === "today").map((t) => ({ id: t.id, text: t.text, note: t.note })),
          week: activeTodos.filter((t) => t.bucket === "week").map((t) => ({ id: t.id, text: t.text, note: t.note })),
          somedayCount: activeTodos.filter((t) => t.bucket === "someday").length,
        },
        habits: habits
          .map((h) => h.data)
          .filter((h) => !h.paused)
          .sort((a, b) => a.order - b.order)
          .map((h) => {
            const log = todayLogs.get(h.id);
            return {
              id: h.id,
              name: h.name,
              type: h.type,
              pinnedToToday: h.pinnedToToday,
              todayPositive: log?.positiveCount ?? 0,
              todayNegative: log?.negativeCount ?? 0,
              leafType: log?.leafType ?? null,
            };
          }),
        plans: plans.map((p) => {
          const allSteps = p.data.stages.flatMap((s) => s.steps);
          const doneCount = allSteps.filter((s) => s.done).length;
          return {
            id: p.data.id,
            title: p.data.title,
            cadence: p.data.cadence,
            doneSteps: doneCount,
            totalSteps: allSteps.length,
          };
        }),
        recentJournal: entries.slice(0, 5).map((e) => ({
          id: e.data.id,
          title: e.data.title,
          emotions: e.data.emotions,
          summary: e.data.aiSummary ?? e.data.content.plainText.slice(0, 220),
          createdAt: e.data.createdAt,
        })),
        pinnedThoughts: thoughts
          .map((t) => t.data)
          .filter((t) => t.pinned)
          .slice(0, 5)
          .map((t) => ({
            id: t.id,
            title: t.title,
            readWhen: t.readWhen ?? null,
            anchorQuote: t.anchorQuote ?? null,
            tinyStep: t.tinyStep ?? null,
          })),
        shopping: activeList
          ? {
              pendingItems: activeList.items.filter((i) => !i.inCart).length,
              inCartItems: activeList.items.filter((i) => i.inCart).length,
              budgetCop: activeList.budgetCop ?? null,
            }
          : null,
        myBase: {
          phrases: phrases.map((p) => p.data).filter((p) => p.active).map((p) => p.text),
          boundaries: boundaries
            .map((b) => b.data)
            .filter((b) => b.active)
            .sort((a, b) => a.order - b.order)
            .map((b) => ({ category: b.category, text: b.text })),
        },
      };
    },
  },
  {
    name: "laifos_search",
    description:
      "Búsqueda global rápida en toda tu bóveda de LaifOS (diario, pensamientos, pendientes, planes, hábitos, compras, frases y límites) en una sola llamada.",
    action: "read",
    entityType: "global_search",
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string", description: "Texto o palabra clave a buscar." },
        limit: { type: "number", description: "Máximo de resultados totales (1-40, defecto 15)." },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = searchArgs.parse(rawArgs);
      const q = args.query.toLowerCase();
      const [todos, habits, entries, plans, thoughts, phrases, boundaries, lists] = await Promise.all([
        repo.list("todo_item", todoItemSchema),
        repo.list("habit", habitSchema),
        repo.list("journal_entry", journalEntrySchema),
        repo.list("plan", planSchema),
        repo.list("thought", thoughtSchema),
        repo.list("phrase", phraseSchema),
        repo.list("boundary", boundarySchema),
        repo.list("shopping_list", shoppingListSchema),
      ]);

      const hits: Array<{ type: string; id: string; title: string; snippet: string; updatedAt: string }> = [];

      for (const e of entries) {
        const hay = `${e.data.title}\n${e.data.content.plainText}\n${e.data.emotions.join(" ")}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            type: "journal_entry",
            id: e.data.id,
            title: e.data.title || "Sin título",
            snippet: e.data.content.plainText.slice(0, 200),
            updatedAt: e.data.updatedAt,
          });
        }
      }
      for (const t of thoughts) {
        const hay = `${t.data.title}\n${t.data.body}\n${t.data.topics.join(" ")}\n${t.data.readWhen ?? ""}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            type: "thought",
            id: t.data.id,
            title: t.data.title || "Pensamiento",
            snippet: t.data.body.slice(0, 200),
            updatedAt: t.data.updatedAt,
          });
        }
      }
      for (const todo of todos) {
        if (`${todo.data.text}\n${todo.data.note ?? ""}`.toLowerCase().includes(q)) {
          hits.push({
            type: "todo_item",
            id: todo.data.id,
            title: todo.data.text,
            snippet: `bucket=${todo.data.bucket} done=${todo.data.done}`,
            updatedAt: todo.data.updatedAt,
          });
        }
      }
      for (const plan of plans) {
        const stepsText = plan.data.stages.flatMap((s) => [s.title, ...s.steps.map((st) => st.text)]).join(" ");
        if (`${plan.data.title}\n${stepsText}`.toLowerCase().includes(q)) {
          hits.push({
            type: "plan",
            id: plan.data.id,
            title: plan.data.title,
            snippet: stepsText.slice(0, 200),
            updatedAt: plan.data.updatedAt,
          });
        }
      }
      for (const h of habits) {
        if (`${h.data.name}\n${h.data.contextNote ?? ""}\n${h.data.successDefinition ?? ""}`.toLowerCase().includes(q)) {
          hits.push({
            type: "habit",
            id: h.data.id,
            title: h.data.name,
            snippet: h.data.successDefinition ?? h.data.type,
            updatedAt: h.data.updatedAt,
          });
        }
      }
      for (const p of phrases) {
        if (p.data.text.toLowerCase().includes(q)) {
          hits.push({ type: "phrase", id: p.data.id, title: "Frase base", snippet: p.data.text, updatedAt: p.data.updatedAt });
        }
      }
      for (const b of boundaries) {
        if (b.data.text.toLowerCase().includes(q)) {
          hits.push({ type: "boundary", id: b.data.id, title: `Límite (${b.data.category})`, snippet: b.data.text, updatedAt: b.data.updatedAt });
        }
      }
      const activeList = lists[0]?.data;
      if (activeList) {
        for (const item of activeList.items) {
          if (`${item.name}\n${item.note ?? ""}`.toLowerCase().includes(q)) {
            hits.push({
              type: "shopping_item",
              id: item.id,
              title: item.name,
              snippet: `${item.quantity} ${item.unit} (${item.store}) inCart=${item.inCart}`,
              updatedAt: activeList.updatedAt ?? "",
            });
          }
        }
      }

      hits.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return { query: args.query, count: hits.length, results: hits.slice(0, args.limit) };
    },
  },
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
