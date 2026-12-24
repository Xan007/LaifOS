import { planSchema, thoughtSchema, type Plan, type Thought } from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

const planUpsertArgs = z.object({
  id: z.string().min(1).max(128).optional(),
  title: z.string().trim().min(1).max(280).optional(),
  cadence: z.enum(["once", "daily"]).optional(),
  colorHue: z.number().min(0).max(360).optional(),
  stages: z
    .array(
      z.object({
        id: z.string().min(1).max(128).optional(),
        title: z.string().trim().min(1).max(160),
        steps: z.array(
          z.object({
            id: z.string().min(1).max(128).optional(),
            text: z.string().trim().min(1).max(240),
            done: z.boolean().default(false),
            when: z.string().max(80).optional(),
          }),
        ),
      }),
    )
    .optional(),
  delete: z.boolean().optional(),
});

const planStepToggleArgs = z.object({
  planId: z.string().min(1).max(128),
  stepId: z.string().min(1).max(128),
  done: z.boolean(),
});

const thoughtsListArgs = z.object({
  query: z.string().max(120).optional(),
  topic: z.string().max(60).optional(),
  pinnedOnly: z.boolean().optional(),
  limit: z.number().int().min(1).max(30).default(15),
});

const thoughtUpsertArgs = z.object({
  id: z.string().min(1).max(128).optional(),
  title: z.string().max(240).optional(),
  body: z.string().max(40_000).optional(),
  topics: z.array(z.string().min(1).max(60)).max(24).optional(),
  pinned: z.boolean().optional(),
  readWhen: z.string().max(240).optional(),
  linkedEmotions: z.array(z.string().min(1).max(80)).max(24).optional(),
  tinyStep: z.string().max(280).optional(),
  anchorQuote: z.string().max(320).optional(),
  delete: z.boolean().optional(),
});

const thoughtPostscriptArgs = z.object({
  id: z.string().min(1).max(128),
  text: z.string().trim().min(1).max(2_000),
});

export const PLAN_AND_THOUGHT_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_plans_list",
    description: "Lista todos los planes estilo post-it de LaifOS con sus etapas y pasos.",
    action: "read",
    entityType: "plan",
    inputSchema: { type: "object", properties: {} },
    execute: async (repo) => {
      const plans = await repo.list("plan", planSchema);
      return { count: plans.length, plans: plans.map((p) => p.data) };
    },
  },
  {
    name: "laifos_plan_upsert",
    description: "Crea un nuevo plan post-it con etapas y pasos, o edita/elimina un plan existente.",
    action: "write",
    entityType: "plan",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Si se omite, crea un plan nuevo." },
        title: { type: "string" },
        cadence: { type: "string", enum: ["once", "daily"] },
        colorHue: { type: "number" },
        stages: {
          type: "array",
          items: {
            type: "object",
            required: ["title", "steps"],
            properties: {
              id: { type: "string" },
              title: { type: "string" },
              steps: {
                type: "array",
                items: {
                  type: "object",
                  required: ["text"],
                  properties: {
                    id: { type: "string" },
                    text: { type: "string" },
                    done: { type: "boolean" },
                    when: { type: "string" },
                  },
                },
              },
            },
          },
        },
        delete: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = planUpsertArgs.parse(rawArgs);
      const now = new Date().toISOString();
      const normalizedStages = args.stages?.map((st) => ({
        id: st.id ?? crypto.randomUUID(),
        title: st.title,
        steps: st.steps.map((s) => ({
          id: s.id ?? crypto.randomUUID(),
          text: s.text,
          done: s.done ?? false,
          ...(s.when ? { when: s.when } : {}),
        })),
      }));

      if (args.id) {
        const existing = await repo.get("plan", planSchema, args.id);
        if (!existing) throw new Error("PLAN_NOT_FOUND");
        const deletedAt = args.delete ? now : null;
        const updated: Plan = {
          ...existing.data,
          title: args.title ?? existing.data.title,
          cadence: args.cadence ?? existing.data.cadence,
          colorHue: args.colorHue ?? existing.data.colorHue,
          stages: normalizedStages ?? existing.data.stages,
          updatedAt: now,
          deletedAt,
        };
        await repo.put("plan", planSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
        return { updated };
      }

      if (!args.title) throw new Error("TITLE_REQUIRED");
      const created: Plan = {
        id: crypto.randomUUID(),
        title: args.title,
        cadence: args.cadence ?? "once",
        colorHue: args.colorHue ?? 255,
        tapBehavior: "quick-fill",
        stages: normalizedStages ?? [{ id: crypto.randomUUID(), title: "Pasos", steps: [] }],
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await repo.put("plan", planSchema, created, { baseVersion: 0, updatedAt: now });
      return { created };
    },
  },
  {
    name: "laifos_plan_step_toggle",
    description: "Marca o desmarca un paso (o subpaso) específico dentro de un plan.",
    action: "write",
    entityType: "plan",
    inputSchema: {
      type: "object",
      required: ["planId", "stepId", "done"],
      properties: {
        planId: { type: "string" },
        stepId: { type: "string" },
        done: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = planStepToggleArgs.parse(rawArgs);
      const existing = await repo.get("plan", planSchema, args.planId);
      if (!existing) throw new Error("PLAN_NOT_FOUND");
      let found = false;
      const stages = existing.data.stages.map((stage) => ({
        ...stage,
        steps: stage.steps.map((step) => {
          if (step.id === args.stepId) {
            found = true;
            return { ...step, done: args.done };
          }
          if (step.substeps?.some((sub) => sub.id === args.stepId)) {
            found = true;
            return {
              ...step,
              substeps: step.substeps.map((sub) =>
                sub.id === args.stepId ? { ...sub, done: args.done } : sub,
              ),
            };
          }
          return step;
        }),
      }));
      if (!found) throw new Error("STEP_NOT_FOUND");
      const now = new Date().toISOString();
      const updated: Plan = { ...existing.data, stages, updatedAt: now };
      await repo.put("plan", planSchema, updated, { baseVersion: existing.version, updatedAt: now });
      return { planId: updated.id, stepId: args.stepId, done: args.done };
    },
  },
  {
    name: "laifos_thoughts_list",
    description: "Lista y busca en tus Pensamientos (notas largas, anclas, readWhen, tinyStep y posdatas).",
    action: "read",
    entityType: "thought",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string" },
        topic: { type: "string" },
        pinnedOnly: { type: "boolean" },
        limit: { type: "number" },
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
          if (q && !`${t.title}\n${t.body}\n${t.readWhen ?? ""}\n${t.anchorQuote ?? ""}`.toLowerCase().includes(q)) {
            return false;
          }
          return true;
        })
        .slice(0, args.limit);
      return { count: filtered.length, thoughts: filtered };
    },
  },
  {
    name: "laifos_thought_upsert",
    description: "Crea, edita, fija o elimina un Pensamiento en LaifOS.",
    action: "write",
    entityType: "thought",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string" },
        title: { type: "string" },
        body: { type: "string" },
        topics: { type: "array", items: { type: "string" } },
        pinned: { type: "boolean" },
        readWhen: { type: "string" },
        linkedEmotions: { type: "array", items: { type: "string" } },
        tinyStep: { type: "string" },
        anchorQuote: { type: "string" },
        delete: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = thoughtUpsertArgs.parse(rawArgs);
      const now = new Date().toISOString();
      if (args.id) {
        const existing = await repo.get("thought", thoughtSchema, args.id);
        if (!existing) throw new Error("THOUGHT_NOT_FOUND");
        const deletedAt = args.delete ? now : null;
        const updated: Thought = {
          ...existing.data,
          title: args.title ?? existing.data.title,
          body: args.body ?? existing.data.body,
          topics: args.topics ?? existing.data.topics,
          pinned: args.pinned ?? existing.data.pinned,
          readWhen: args.readWhen ?? existing.data.readWhen,
          linkedEmotions: args.linkedEmotions ?? existing.data.linkedEmotions,
          tinyStep: args.tinyStep ?? existing.data.tinyStep,
          anchorQuote: args.anchorQuote ?? existing.data.anchorQuote,
          updatedAt: now,
          deletedAt,
        };
        await repo.put("thought", thoughtSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
        return { updated };
      }
      const created: Thought = {
        id: crypto.randomUUID(),
        title: args.title ?? "",
        body: args.body ?? "",
        topics: args.topics ?? [],
        pinned: args.pinned ?? false,
        ...(args.readWhen ? { readWhen: args.readWhen } : {}),
        ...(args.linkedEmotions ? { linkedEmotions: args.linkedEmotions } : {}),
        ...(args.tinyStep ? { tinyStep: args.tinyStep } : {}),
        ...(args.anchorQuote ? { anchorQuote: args.anchorQuote } : {}),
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
    description: "Añade una posdata (postscript) fechada a un Pensamiento existente.",
    action: "write",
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
