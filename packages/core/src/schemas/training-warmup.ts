import { z } from "zod";
import { idSchema } from "./common.ts";

export const warmupStepSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1).max(120),
  durationSeconds: z.number().int().min(5).max(600),
  cue: z.string().trim().max(240).optional(),
  transitionSeconds: z.number().int().min(0).max(60).optional(),
});
export type WarmupStep = z.infer<typeof warmupStepSchema>;

export const warmupModeSchema = z.enum(["auto", "global", "custom"]);
export type WarmupMode = z.infer<typeof warmupModeSchema>;

export const exerciseEffortSchema = z.enum(["easy", "target", "failure"]);
export type ExerciseEffort = z.infer<typeof exerciseEffortSchema>;

export const EXERCISE_EFFORT_LABELS_ES: Record<ExerciseEffort, string> = {
  easy: "Sobrado",
  target: "En punto (1–2 RIR)",
  failure: "Al límite",
};
