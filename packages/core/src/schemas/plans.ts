import { progressFields } from "./schedule.ts";
import { z } from "zod";
import { idSchema, isoTimestampSchema, mediaRefSchema } from "./common.ts";

export const planCadenceSchema = z.enum(["once", "daily"]);
export const planTapBehaviorSchema = z.enum(["open-canvas", "quick-fill"]);
export const todoBucketSchema = z.enum(["today", "week", "someday"]);

export const planFillSchema = z.object({
  /** Optional ink color token or CSS value for simple brush fills. */
  ink: z.string().max(64).optional(),
  /** Serialized stroke/drawing data URL or vector payload. */
  drawing: z.string().max(500_000).optional(),
  /** Optional GIF/image reference from Klipy or local upload. */
  gif: mediaRefSchema.optional(),
  /** Optional reveal mask data URL used with GIF scratch-off fills. */
  mask: z.string().max(500_000).optional(),
});

export const planSubstepSchema = z.object({
  id: idSchema,
  text: z.string().min(1).max(240),
  done: z.boolean(),
  fill: planFillSchema.optional(),
});

export const planStepSchema = z.object({
  id: idSchema,
  text: z.string().min(1).max(240),
  done: z.boolean(),
  when: z.string().max(80).optional(),
  fill: planFillSchema.optional(),
  substeps: z.array(planSubstepSchema).optional(),
});

export const planStageSchema = z.object({
  id: idSchema,
  title: z.string().min(1).max(160),
  steps: z.array(planStepSchema),
});

export const planSchema = z.object({
  ...progressFields,
  id: idSchema,
  title: z.string().min(1).max(280),
  cadence: planCadenceSchema,
  counted: z.boolean().optional(),
  colorHue: z.number().min(0).max(360),
  colorTint: z.number().min(0).max(100).optional(),
  followTheme: z.boolean().optional(),
  tapBehavior: planTapBehaviorSchema,
  defaultFill: planFillSchema.optional(),
  stages: z.array(planStageSchema),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});

export const todoItemSchema = z.object({
  ...progressFields,
  id: idSchema,
  text: z.string().min(1).max(280),
  note: z.string().max(240).optional(),
  done: z.boolean(),
  bucket: todoBucketSchema,
  createdAt: isoTimestampSchema,
  completedAt: isoTimestampSchema.nullable().optional(),
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});

export type PlanCadence = z.infer<typeof planCadenceSchema>;
export type PlanTapBehavior = z.infer<typeof planTapBehaviorSchema>;
export type PlanFill = z.infer<typeof planFillSchema>;
export type PlanSubstep = z.infer<typeof planSubstepSchema>;
export type PlanStep = z.infer<typeof planStepSchema>;
export type PlanStage = z.infer<typeof planStageSchema>;
export type Plan = z.infer<typeof planSchema>;
export type TodoBucket = z.infer<typeof todoBucketSchema>;
export type TodoItem = z.infer<typeof todoItemSchema>;
