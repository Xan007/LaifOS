import { journalEntrySchema, type JournalEntry } from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

function plainTextToTiptapDoc(text: string): Record<string, unknown> {
  const paragraphs = text
    .split(/\r?\n/)
    .map((line) => line.trimEnd())
    .map((line) =>
      line.length > 0
        ? { type: "paragraph", content: [{ type: "text", text: line }] }
        : { type: "paragraph" },
    );
  return {
    type: "doc",
    content: paragraphs.length > 0 ? paragraphs : [{ type: "paragraph" }],
  };
}

function appendTextToTiptapDoc(
  existingDoc: Record<string, unknown>,
  textToAppend: string,
): Record<string, unknown> {
  const addition = plainTextToTiptapDoc(textToAppend);
  const existingContent = Array.isArray(existingDoc.content) ? existingDoc.content : [];
  const addedContent = Array.isArray(addition.content) ? addition.content : [];
  return { ...existingDoc, type: "doc", content: [...existingContent, ...addedContent] };
}

const journalListArgs = z.object({
  query: z.string().max(120).optional(),
  emotion: z.string().max(80).optional(),
  limit: z.number().int().min(1).max(30).default(10),
});

const journalGetArgs = z.object({ id: z.string().min(1).max(128) });

const journalCreateArgs = z.object({
  title: z.string().max(200).default(""),
  text: z.string().min(1).max(40_000),
  emotions: z.array(z.string().min(1).max(80)).max(12).default([]),
  aiSummary: z.string().max(500).optional(),
  toReread: z.boolean().default(false),
});

const journalAppendArgs = z.object({
  id: z.string().min(1).max(128),
  text: z.string().min(1).max(20_000),
  addEmotions: z.array(z.string().min(1).max(80)).max(8).optional(),
});

const journalUpdateArgs = z.object({
  id: z.string().min(1).max(128),
  title: z.string().max(200).optional(),
  text: z.string().min(1).max(40_000).optional(),
  emotions: z.array(z.string().min(1).max(80)).max(12).optional(),
  aiSummary: z.string().max(500).optional(),
  toReread: z.boolean().optional(),
  delete: z.boolean().optional(),
});

export const JOURNAL_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_journal_list",
    description: "Busca o lista entradas recientes del diario por palabra clave o emoción.",
    action: "read",
    entityType: "journal_entry",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        emotion: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 30, description: "Máximo de entradas (1-30, defecto 10)." },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = journalListArgs.parse(rawArgs ?? {});
      const entries = await repo.list("journal_entry", journalEntrySchema);
      const q = args.query?.trim().toLowerCase();
      const em = args.emotion?.trim().toLowerCase();

      const filtered = entries
        .map((e) => e.data)
        .filter((e) => {
          if (q && !`${e.title}\n${e.content.plainText}\n${e.aiSummary ?? ""}`.toLowerCase().includes(q)) return false;
          if (em && !e.emotions.some((x) => x.toLowerCase().includes(em))) return false;
          return true;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .slice(0, args.limit);

      return {
        count: filtered.length,
        entries: filtered.map((e) => ({
          id: e.id,
          title: e.title,
          emotions: e.emotions,
          toReread: e.toReread,
          preview: e.aiSummary ?? e.content.plainText.slice(0, 280),
          createdAt: e.createdAt,
          updatedAt: e.updatedAt,
        })),
      };
    },
  },
  {
    name: "laifos_journal_get",
    description: "Lee el contenido completo de una entrada del diario por su id.",
    action: "read",
    entityType: "journal_entry",
    inputSchema: { type: "object", required: ["id"], properties: { id: { type: "string" } } },
    execute: async (repo, rawArgs) => {
      const args = journalGetArgs.parse(rawArgs);
      const found = await repo.get("journal_entry", journalEntrySchema, args.id);
      if (!found) throw new Error("JOURNAL_NOT_FOUND");
      return {
        id: found.data.id,
        title: found.data.title,
        plainText: found.data.content.plainText,
        emotions: found.data.emotions,
        emotionCheckIns: found.data.emotionCheckIns ?? [],
        aiSummary: found.data.aiSummary ?? null,
        toReread: found.data.toReread,
        createdAt: found.data.createdAt,
        updatedAt: found.data.updatedAt,
      };
    },
  },
  {
    name: "laifos_journal_create",
    description: "Crea una nueva entrada de diario en LaifOS.",
    action: "write",
    destructive: false,
    idempotent: false,
    entityType: "journal_entry",
    inputSchema: {
      type: "object",
      required: ["text"],
      properties: {
        title: { type: "string" },
        text: { type: "string" },
        emotions: { type: "array", items: { type: "string" } },
        aiSummary: { type: "string" },
        toReread: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = journalCreateArgs.parse(rawArgs);
      const now = new Date().toISOString();
      const entry: JournalEntry = {
        id: crypto.randomUUID(),
        title: args.title,
        content: { doc: plainTextToTiptapDoc(args.text), plainText: args.text },
        emotions: args.emotions,
        toReread: args.toReread,
        ...(args.aiSummary ? { aiSummary: args.aiSummary } : {}),
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await repo.put("journal_entry", journalEntrySchema, entry, { baseVersion: 0, updatedAt: now });
      return { id: entry.id, title: entry.title, createdAt: entry.createdAt };
    },
  },
  {
    name: "laifos_journal_append",
    description: "Añade texto adicional y/o emociones a una entrada de diario existente.",
    action: "write",
    destructive: false,
    idempotent: false,
    entityType: "journal_entry",
    inputSchema: {
      type: "object",
      required: ["id", "text"],
      properties: {
        id: { type: "string" },
        text: { type: "string" },
        addEmotions: { type: "array", items: { type: "string" } },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = journalAppendArgs.parse(rawArgs);
      const existing = await repo.get("journal_entry", journalEntrySchema, args.id);
      if (!existing) throw new Error("JOURNAL_NOT_FOUND");
      const now = new Date().toISOString();
      const mergedEmotions = args.addEmotions?.length
        ? Array.from(new Set([...existing.data.emotions, ...args.addEmotions]))
        : existing.data.emotions;

      const updated: JournalEntry = {
        ...existing.data,
        content: {
          doc: appendTextToTiptapDoc(existing.data.content.doc, args.text),
          plainText: existing.data.content.plainText
            ? `${existing.data.content.plainText}\n\n${args.text}`
            : args.text,
        },
        emotions: mergedEmotions,
        updatedAt: now,
      };
      await repo.put("journal_entry", journalEntrySchema, updated, { baseVersion: existing.version, updatedAt: now });
      return { id: updated.id, updatedAt: now };
    },
  },
  {
    name: "laifos_journal_update",
    description: "Edita título, texto completo, emociones, resumen, marca de releer o elimina una entrada del diario.",
    action: "write",
    entityType: "journal_entry",
    inputSchema: {
      type: "object",
      required: ["id"],
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        text: { type: "string" },
        emotions: { type: "array", items: { type: "string" } },
        aiSummary: { type: "string" },
        toReread: { type: "boolean" },
        delete: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = journalUpdateArgs.parse(rawArgs);
      const existing = await repo.get("journal_entry", journalEntrySchema, args.id);
      if (!existing) throw new Error("JOURNAL_NOT_FOUND");
      const now = new Date().toISOString();
      const deletedAt = args.delete ? now : null;
      const updated: JournalEntry = {
        ...existing.data,
        title: args.title ?? existing.data.title,
        content: args.text
          ? { doc: plainTextToTiptapDoc(args.text), plainText: args.text }
          : existing.data.content,
        emotions: args.emotions ?? existing.data.emotions,
        aiSummary: args.aiSummary ?? existing.data.aiSummary,
        toReread: args.toReread ?? existing.data.toReread,
        updatedAt: now,
        deletedAt,
      };
      await repo.put("journal_entry", journalEntrySchema, updated, {
        baseVersion: existing.version,
        updatedAt: now,
        deletedAt,
      });
      return { id: updated.id, deleted: Boolean(deletedAt), updatedAt: now };
    },
  },
];
