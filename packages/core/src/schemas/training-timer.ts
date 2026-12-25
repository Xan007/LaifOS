import { z } from "zod";
import { idSchema, isoTimestampSchema } from "./common.ts";

export const TIMER_MODES = ["intervals", "tabata", "emom", "amrap", "stopwatch"] as const;
export const timerModeSchema = z.enum(TIMER_MODES);
export type TimerMode = z.infer<typeof timerModeSchema>;

export const TIMER_MODE_LABELS_ES: Record<TimerMode, string> = {
  intervals: "Intervalos",
  tabata: "Tabata",
  emom: "EMOM",
  amrap: "AMRAP",
  stopwatch: "Libre",
};

export const timerPresetConfigSchema = z.object({
  mode: timerModeSchema,
  prepSeconds: z.number().int().min(0).max(60).default(5),
  workSeconds: z.number().int().min(0).max(3600).default(40),
  restSeconds: z.number().int().min(0).max(600).default(20),
  rounds: z.number().int().min(1).max(99).default(6),
  cycles: z.number().int().min(1).max(20).default(1),
  cycleRestSeconds: z.number().int().min(0).max(600).default(60),
  amrapMinutes: z.number().int().min(1).max(180).default(12),
  roundLabels: z.array(z.string().trim().max(80)).max(40).default([]),
  roundExerciseIds: z.array(idSchema).max(40).default([]),
  roundDurationsSec: z.array(z.number().int().min(1).max(3600)).max(40).optional(),
  roundRestSeconds: z.array(z.number().int().min(0).max(600)).max(40).optional(),
  roundCues: z.array(z.string().trim().max(220)).max(40).optional(),
  restLabel: z.string().trim().max(40).optional(),
});
export type TimerPresetConfig = z.infer<typeof timerPresetConfigSchema>;

export const savedWorkoutTimerSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1).max(80),
  config: timerPresetConfigSchema,
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});
export type SavedWorkoutTimer = z.infer<typeof savedWorkoutTimerSchema>;
