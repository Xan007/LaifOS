import { planSchema, timingSchema, type Plan } from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";
import { TIMING_JSON_SCHEMA } from "./tools-todos.ts";
import { THOUGHT_TOOLS } from "./tools-thoughts.ts";

const planUpsertArgs = z.object({
  id: z.string().min(1).max(128).optional(),
  title: z.string().trim().min(1).max(280).optional(),
  cadence: z.enum(["once", "daily"]).optional(),
  colorHue: z.number().min(0).max(360).optional(),
  timing: timingSchema.nullable().optional(),
  reset: z.boolean().optional(),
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

export const PLAN_AND_THOUGHT_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_plans_list",
    description: "Lista todos los planes estilo post-it de LaifOS con sus etapas y pasos.",
    action: "read",
    entityType: "plan",
    inputSchema: { type: "object", properties: {} },
    execute: async (repo) => {
      const plans = await repo.list("plan", planSchema);
      return { count: plans.length, plans: plans.map(({ data: { keepsake: _private, ...plan } }) => plan) };
    },
  },
  {
    name: "laifos_plan_upsert",
    description:
      "Crea un nuevo plan post-it con etapas, pasos y fechas/repetición (timing), o edita, reinicia nueva vuelta (reset) o elimina un plan existente.",
    action: "write",
    entityType: "plan",
    inputSchema: {
      type: "object",
      properties: {
        id: { type: "string", description: "Si se omite, crea un plan nuevo." },
        title: { type: "string" },
        cadence: { type: "string", enum: ["once", "daily"] },
        colorHue: { type: "number", minimum: 0, maximum: 360 },
        timing: TIMING_JSON_SCHEMA,
        reset: {
          type: "boolean",
          description: "Si true sobre un plan existente, limpia los pasos para empezar una nueva vuelta conservando historial.",
        },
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
        const baseStages: Plan["stages"] = normalizedStages ?? existing.data.stages;
        const finalStages = args.reset
          ? baseStages.map((stage) => ({
              ...stage,
              steps: stage.steps.map((step) => ({
                ...step,
                done: false,
                fill: undefined,
                substeps: step.substeps?.map((sub) => ({ ...sub, done: false, fill: undefined })),
              })),
            }))
          : baseStages;
        const nextTiming = args.timing === null ? undefined : (args.timing ?? existing.data.timing);
        const updated: Plan = {
          ...existing.data,
          title: args.title ?? existing.data.title,
          cadence: args.cadence ?? existing.data.cadence,
          colorHue: args.colorHue ?? existing.data.colorHue,
          timing: nextTiming,
          counted: args.reset ? false : existing.data.counted,
          stages: finalStages,
          updatedAt: now,
          deletedAt,
        };
        await repo.put("plan", planSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
        const { keepsake: _private, ...publicPlan } = updated;
        return { updated: publicPlan };
      }

      if (!args.title) throw new Error("TITLE_REQUIRED");
      const created: Plan = {
        id: crypto.randomUUID(),
        title: args.title,
        cadence: args.cadence ?? "once",
        colorHue: args.colorHue ?? 255,
        ...(args.timing ? { timing: args.timing } : {}),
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
    destructive: false,
    idempotent: true,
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
  ...THOUGHT_TOOLS,
];
