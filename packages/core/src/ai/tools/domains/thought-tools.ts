import { z } from "zod";
import { thoughtRereadModeSchema, thoughtSchema, type Thought } from "../../../schemas/thoughts.ts";
import { matchWritingsForMoment } from "../../../journal/writing-matcher.ts";
import { byId, now, tool, uuid } from "../base.ts";

function summarizeThought(thought: Thought) {
  return {
    id: thought.id,
    title: thought.title,
    readWhen: thought.readWhen,
    linkedEmotions: thought.linkedEmotions ?? [],
    linkedTriggers: thought.linkedTriggers ?? [],
    topics: thought.topics ?? [],
    rereadMode: thought.rereadMode ?? "context",
    anchorQuote: thought.anchorQuote,
    tinyStep: thought.tinyStep,
    helpfulCount: thought.helpfulCount ?? 0,
    pinned: thought.pinned,
    updatedAt: thought.updatedAt,
  };
}

export const thoughtTools = [
  tool(
    "journal",
    "list_thoughts",
    "List personal writings ('Escritos' / 'De mí para mí') with readWhen triggers, linked emotions, triggers, topics, anchorQuote, tinyStep and helpfulCount.",
    "read",
    z.object({
      limit: z.number().int().min(1).max(50).default(20),
    }),
    async (input, ctx) => {
      const items = await ctx.repo.list("thought", thoughtSchema);
      const sorted = items
        .slice()
        .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, input.limit);
      return sorted.map(summarizeThought);
    },
  ),

  tool(
    "journal",
    "find_helpful_thought",
    "Find the most relevant personal writing ('Escrito') for what the user is feeling or facing right now.",
    "read",
    z.object({
      emotions: z.array(z.string().min(1).max(80)).max(12).optional(),
      triggers: z.array(z.string().min(1).max(80)).max(12).optional(),
      queryText: z.string().max(400).optional(),
      lowEnergy: z.boolean().optional(),
      limit: z.number().int().min(1).max(5).default(3),
    }),
    async (input, ctx) => {
      const items = await ctx.repo.list("thought", thoughtSchema);
      const matches = matchWritingsForMoment(input, items);
      return matches.map((m) => ({
        ...summarizeThought(m.thought),
        score: m.score,
        reason: m.reason,
      }));
    },
  ),

  tool(
    "journal",
    "get_thought",
    "Read the full body and postscripts of a personal writing ('Escrito') by id.",
    "read",
    byId,
    async (input, ctx) => {
      const item = await ctx.repo.get("thought", thoughtSchema, input.id);
      if (!item || item.deletedAt) return null;
      return item;
    },
  ),

  tool(
    "journal",
    "create_thought",
    "Create a personal writing ('Escrito' / 'De mí para mí') linked to a moment, emotions or triggers.",
    "write",
    z.object({
      title: z.string().max(240).default(""),
      body: z.string().min(1).max(40_000),
      topics: z.array(z.string().min(1).max(60)).max(24).default([]),
      rereadMode: thoughtRereadModeSchema.optional(),
      readWhen: z.string().max(240).optional(),
      linkedEmotions: z.array(z.string().min(1).max(80)).max(24).optional(),
      linkedTriggers: z.array(z.string().min(1).max(140)).max(24).optional(),
      tinyStep: z.string().max(280).optional(),
      anchorQuote: z.string().max(320).optional(),
      pinned: z.boolean().default(false),
    }),
    async (input, ctx) => {
      const timestamp = now();
      const created: Thought = {
        id: `tho-${uuid()}`,
        title: input.title,
        body: input.body,
        topics: input.topics,
        rereadMode: input.rereadMode,
        pinned: input.pinned,
        readWhen: input.readWhen,
        linkedEmotions: input.linkedEmotions,
        linkedTriggers: input.linkedTriggers,
        tinyStep: input.tinyStep,
        anchorQuote: input.anchorQuote,
        createdAt: timestamp,
        updatedAt: timestamp,
        deletedAt: null,
      };
      await ctx.repo.put("thought", thoughtSchema, created);
      ctx.remember(async () => {
        await ctx.repo.softDelete("thought", thoughtSchema, created.id);
        await ctx.changed("thought");
      });
      await ctx.changed("thought");
      return summarizeThought(created);
    },
  ),

  tool(
    "journal",
    "update_thought",
    "Update a personal writing ('Escrito') or append a dated postscript without overwriting the original body.",
    "write",
    z.object({
      id: z.string().min(1).max(128),
      title: z.string().max(240).optional(),
      body: z.string().max(40_000).optional(),
      topics: z.array(z.string().min(1).max(60)).max(24).optional(),
      rereadMode: thoughtRereadModeSchema.optional(),
      readWhen: z.string().max(240).optional(),
      linkedEmotions: z.array(z.string().min(1).max(80)).max(24).optional(),
      linkedTriggers: z.array(z.string().min(1).max(140)).max(24).optional(),
      tinyStep: z.string().max(280).optional(),
      anchorQuote: z.string().max(320).optional(),
      pinned: z.boolean().optional(),
      appendPostscript: z.string().min(1).max(2_000).optional(),
    }),
    async (input, ctx) => {
      const existing = await ctx.repo.get("thought", thoughtSchema, input.id);
      if (!existing || existing.deletedAt) return null;
      const timestamp = now();
      const postscripts = input.appendPostscript
        ? [...(existing.postscripts ?? []), { id: `ps-${uuid()}`, text: input.appendPostscript, createdAt: timestamp }]
        : existing.postscripts;
      const updated: Thought = {
        ...existing,
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.body !== undefined ? { body: input.body } : {}),
        ...(input.topics !== undefined ? { topics: input.topics } : {}),
        ...(input.rereadMode !== undefined ? { rereadMode: input.rereadMode } : {}),
        ...(input.readWhen !== undefined ? { readWhen: input.readWhen } : {}),
        ...(input.linkedEmotions !== undefined ? { linkedEmotions: input.linkedEmotions } : {}),
        ...(input.linkedTriggers !== undefined ? { linkedTriggers: input.linkedTriggers } : {}),
        ...(input.tinyStep !== undefined ? { tinyStep: input.tinyStep } : {}),
        ...(input.anchorQuote !== undefined ? { anchorQuote: input.anchorQuote } : {}),
        ...(input.pinned !== undefined ? { pinned: input.pinned } : {}),
        ...(postscripts !== undefined ? { postscripts } : {}),
        updatedAt: timestamp,
      };
      await ctx.repo.put("thought", thoughtSchema, updated);
      ctx.remember(async () => {
        await ctx.repo.put("thought", thoughtSchema, existing);
        await ctx.changed("thought");
      });
      await ctx.changed("thought");
      return summarizeThought(updated);
    },
  ),

  tool(
    "journal",
    "mark_thought_helpful",
    "Record that rereading a personal writing ('Escrito') was helpful today.",
    "write",
    byId,
    async (input, ctx) => {
      const existing = await ctx.repo.get("thought", thoughtSchema, input.id);
      if (!existing || existing.deletedAt) return null;
      const timestamp = now();
      const updated: Thought = {
        ...existing,
        helpfulCount: (existing.helpfulCount ?? 0) + 1,
        lastHelpfulAt: timestamp,
        updatedAt: timestamp,
      };
      await ctx.repo.put("thought", thoughtSchema, updated);
      ctx.remember(async () => {
        await ctx.repo.put("thought", thoughtSchema, existing);
        await ctx.changed("thought");
      });
      await ctx.changed("thought");
      return { id: updated.id, helpfulCount: updated.helpfulCount, lastHelpfulAt: updated.lastHelpfulAt };
    },
  ),
];
