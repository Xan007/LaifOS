import { thoughtRereadModeSchema, thoughtSchema, type Thought } from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

const thoughtsListArgs = z.object({
  query: z.string().max(120).optional(),
  topic: z.string().max(60).optional(),
  pinnedOnly: z.boolean().optional(),
  limit: z.number().int().min(1).max(30).default(15),
});

const thoughtGetArgs = z.object({
  id: z.string().min(1).max(128),
});

const thoughtUpsertArgs = z.object({
  id: z.string().min(1).max(128).optional(),
  title: z.string().max(240).optional(),
  body: z.string().max(40_000).optional(),
  topics: z.array(z.string().min(1).max(60)).max(24).optional(),
  rereadMode: thoughtRereadModeSchema.optional(),
  pinned: z.boolean().optional(),
  readWhen: z.string().max(240).optional(),
  linkedEmotions: z.array(z.string().min(1).max(80)).max(24).optional(),
  linkedTriggers: z.array(z.string().min(1).max(140)).max(24).optional(),
  tinyStep: z.string().max(280).optional(),
  anchorQuote: z.string().max(320).optional(),
  markHelpful: z.boolean().optional(),
  delete: z.boolean().optional(),
});

const thoughtPostscriptArgs = z.object({
  id: z.string().min(1).max(128),
  text: z.string().trim().min(1).max(2_000),
});

export const THOUGHT_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_thoughts_list",
    description:
      "Lista y busca en tus Escritos/Pensamientos (título, cuerpo, temas, anclas, readWhen, tinyStep y posdatas).",
    action: "read",
    entityType: "thought",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        topic: { type: "string" },
        pinnedOnly: { type: "boolean" },
        limit: { type: "integer", minimum: 1, maximum: 30, description: "Máximo de escritos (1-30, defecto 15)." },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = thoughtsListArgs.parse(rawArgs ?? {});
      const list = await repo.list("thought", thoughtSchema);
      const q = args.query?.trim().toLowerCase();
      const topic = args.topic?.trim().toLowerCase();
      const filtered = list
        .map((t) => t.data)
        .filter((t) => {
          if (args.pinnedOnly && !t.pinned) return false;
          if (topic && !t.topics.some((x) => x.toLowerCase() === topic)) return false;
          if (q) {
            const postscriptsText = (t.postscripts ?? []).map((p) => p.text).join("\n");
            const hay = `${t.title}\n${t.body}\n${t.readWhen ?? ""}\n${t.anchorQuote ?? ""}\n${t.topics.join(" ")}\n${postscriptsText}`.toLowerCase();
            if (!hay.includes(q)) return false;
          }
          return true;
        })
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, args.limit);
      return { count: filtered.length, thoughts: filtered };
    },
  },
  {
    name: "laifos_thought_get",
    description:
      "Lee un Escrito/Pensamiento completo por ID incluyendo cuerpo, posdatas, conteo de 'Me sirvió hoy' y etiquetas.",
    action: "read",
    entityType: "thought",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: { id: { type: "string" } },
    },
    execute: async (repo, rawArgs) => {
      const args = thoughtGetArgs.parse(rawArgs);
      const existing = await repo.get("thought", thoughtSchema, args.id);
      if (!existing) throw new Error("THOUGHT_NOT_FOUND");
      return { thought: existing.data };
    },
  },
  {
    name: "laifos_thought_upsert",
    description: "Crea, edita, fija/desfija, marca como útil ('Me sirvió hoy') o elimina un Escrito en LaifOS.",
    action: "write",
    entityType: "thought",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        body: { type: "string" },
        topics: { type: "array", items: { type: "string" } },
        rereadMode: { type: "string", enum: ["context", "untilReady", "manual"] },
        pinned: { type: "boolean" },
        readWhen: { type: "string" },
        linkedEmotions: { type: "array", items: { type: "string" } },
        linkedTriggers: { type: "array", items: { type: "string" } },
        tinyStep: { type: "string" },
        anchorQuote: { type: "string" },
        markHelpful: { type: "boolean" },
        delete: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = thoughtUpsertArgs.parse(rawArgs);
      const now = new Date().toISOString();
      if (args.id) {
        const existing = await repo.get("thought", thoughtSchema, args.id);
        if (!existing) throw new Error("THOUGHT_NOT_FOUND");
        if (args.delete) {
          const tombstone = thoughtSchema.parse({ id: existing.data.id, createdAt: now, updatedAt: now, deletedAt: now });
          await repo.put("thought", thoughtSchema, tombstone, { baseVersion: existing.version, updatedAt: now, deletedAt: now });
          return { deleted: existing.data.id };
        }
        const updated: Thought = {
          ...existing.data,
          title: args.title ?? existing.data.title,
          body: args.body ?? existing.data.body,
          topics: args.topics ?? existing.data.topics,
          rereadMode: args.rereadMode ?? existing.data.rereadMode,
          pinned: args.pinned ?? existing.data.pinned,
          readWhen: args.readWhen ?? existing.data.readWhen,
          linkedEmotions: args.linkedEmotions ?? existing.data.linkedEmotions,
          linkedTriggers: args.linkedTriggers ?? existing.data.linkedTriggers,
          tinyStep: args.tinyStep ?? existing.data.tinyStep,
          anchorQuote: args.anchorQuote ?? existing.data.anchorQuote,
          helpfulCount: args.markHelpful ? (existing.data.helpfulCount ?? 0) + 1 : existing.data.helpfulCount,
          lastHelpfulAt: args.markHelpful ? now : existing.data.lastHelpfulAt,
          updatedAt: now,
          deletedAt: null,
        };
        await repo.put("thought", thoughtSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt: null });
        return { updated };
      }
      const created: Thought = {
        id: crypto.randomUUID(),
        title: args.title ?? "",
        body: args.body ?? "",
        topics: args.topics ?? [],
        ...(args.rereadMode ? { rereadMode: args.rereadMode } : {}),
        pinned: args.pinned ?? false,
        ...(args.readWhen ? { readWhen: args.readWhen } : {}),
        ...(args.linkedEmotions ? { linkedEmotions: args.linkedEmotions } : {}),
        ...(args.linkedTriggers ? { linkedTriggers: args.linkedTriggers } : {}),
        ...(args.tinyStep ? { tinyStep: args.tinyStep } : {}),
        ...(args.anchorQuote ? { anchorQuote: args.anchorQuote } : {}),
        ...(args.markHelpful ? { helpfulCount: 1, lastHelpfulAt: now } : {}),
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await repo.put("thought", thoughtSchema, created, { baseVersion: 0, updatedAt: now });
      return { created };
    },
  },
  {
    name: "laifos_thought_postscript",
    description: "Añade una posdata (postscript) fechada a un Escrito existente.",
    action: "write",
    destructive: false,
    idempotent: false,
    entityType: "thought",
    inputSchema: {
      type: "object",
      required: ["id", "text"],
      properties: { id: { type: "string" }, text: { type: "string" } },
    },
    execute: async (repo, rawArgs) => {
      const args = thoughtPostscriptArgs.parse(rawArgs);
      const existing = await repo.get("thought", thoughtSchema, args.id);
      if (!existing) throw new Error("THOUGHT_NOT_FOUND");
      const now = new Date().toISOString();
      const postscript = { id: crypto.randomUUID(), text: args.text, createdAt: now };
      const updated: Thought = {
        ...existing.data,
        postscripts: [...(existing.data.postscripts ?? []), postscript],
        updatedAt: now,
      };
      await repo.put("thought", thoughtSchema, updated, { baseVersion: existing.version, updatedAt: now });
      return { id: updated.id, postscript };
    },
  },
];
