import {
  bodyFeelAfterSchema,
  dailyWellbeingSchema,
  exerciseEffortSchema,
  exerciseModeSchema,
  exerciseMotionSpecSchema,
  idSchema,
  movementPatternSchema,
  muscleFeelStatusSchema,
  muscleGroupSchema,
  schedulingModeSchema,
  timerPresetConfigSchema,
  trainingEquipmentSchema,
  trainingMediaLinkSchema,
  trainingWikiCategorySchema,
  warmupModeSchema,
  workoutKindSchema,
  workoutSetLogSchema,
  workoutTemplateExerciseSchema,
} from "@laifos/core";
import { z } from "zod";
import {
  TRAINING_MUTATE_ACTIONS,
  TRAINING_MUTATE_INPUT_SCHEMA,
  TRAINING_WARMUP_INPUT_SCHEMA,
} from "./tools-training-input-schema.ts";

export { TRAINING_MUTATE_ACTIONS, TRAINING_MUTATE_INPUT_SCHEMA, TRAINING_WARMUP_INPUT_SCHEMA };

export const sessionEntryInputSchema = z
  .object({
    exerciseId: idSchema.optional(),
    exerciseName: z.string().trim().min(1).max(120).optional(),
    pattern: movementPatternSchema.optional(),
    primaryMuscles: z.array(muscleGroupSchema).max(6).optional(),
    secondaryMuscles: z.array(muscleGroupSchema).max(8).optional(),
    loadNote: z.string().trim().max(120).optional(),
    exerciseNote: z.string().trim().max(400).optional(),
    effort: exerciseEffortSchema.optional(),
    sets: z.array(workoutSetLogSchema).max(30),
  })
  .refine((entry) => Boolean(entry.exerciseId || entry.exerciseName), {
    message: "EXERCISE_ID_OR_NAME_REQUIRED",
  });
export type SessionEntryInput = z.infer<typeof sessionEntryInputSchema>;

export const warmupStepInputSchema = z.object({
  id: idSchema.optional(),
  name: z.string().trim().min(1).max(120),
  durationSeconds: z.number().int().min(5).max(600),
  cue: z.string().trim().max(240).optional(),
  transitionSeconds: z.number().int().min(0).max(60).optional(),
});
export type WarmupStepInput = z.infer<typeof warmupStepInputSchema>;

export const routineVariantInputSchema = z.object({
  label: z.string().trim().min(1).max(60),
  name: z.string().trim().min(1).max(120).optional(),
  notes: z.string().trim().max(4000).optional(),
  executionStyle: z.enum(["sets", "circuit"]).optional(),
  exercises: z.array(workoutTemplateExerciseSchema).max(40).default([]),
});
export type RoutineVariantInput = z.infer<typeof routineVariantInputSchema>;

export const trainingMutateActionSchema = z.enum(TRAINING_MUTATE_ACTIONS);
export type TrainingMutateAction = z.infer<typeof trainingMutateActionSchema>;

export const trainingMutateTargetSchema = z.enum([
  "exercise", "template", "session", "muscle_feel", "wiki_note", "settings", "timer", "warmup", "history",
]);

export const trainingWarmupArgsSchema = z.object({
  scope: z.enum(["global", "routine"]).default("global"),
  operation: z.enum(["set", "clear"]).default("set"),
  routineId: z.string().min(1).max(128).optional(),
  warmupMode: warmupModeSchema.optional(),
  steps: z.array(warmupStepInputSchema).max(20).optional(),
});
export type TrainingWarmupArgs = z.infer<typeof trainingWarmupArgsSchema>;

export const trainingMutateArgsSchema = z
  .object({
    action: trainingMutateActionSchema.optional(),
    target: trainingMutateTargetSchema.optional(),
    scope: z.enum(["global", "routine"]).optional(),
    operation: z.enum(["set", "clear"]).optional(),
    id: z.string().min(1).max(128).optional(),
    routineId: z.string().min(1).max(128).optional(),
    exerciseId: z.string().min(1).max(128).optional(),
    sessionId: z.string().min(1).max(128).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    alias: z.string().trim().max(120).optional(),
    pattern: movementPatternSchema.optional(),
    mode: exerciseModeSchema.optional(),
    equipment: z.union([trainingEquipmentSchema, z.array(trainingEquipmentSchema)]).optional(),
    availableEquipment: z.array(trainingEquipmentSchema).optional(),
    todayEquipment: z.array(trainingEquipmentSchema).nullable().optional(),
    primaryMuscles: z.array(muscleGroupSchema).max(6).optional(),
    secondaryMuscles: z.array(muscleGroupSchema).max(8).optional(),
    cue: z.string().trim().max(220).optional(),
    notes: z.string().trim().max(4000).optional(),
    mediaLinks: z.array(trainingMediaLinkSchema).max(12).optional(),
    easierId: z.string().min(1).max(128).nullable().optional(),
    harderId: z.string().min(1).max(128).nullable().optional(),
    motionSpec: exerciseMotionSpecSchema.nullable().optional(),
    clearMotionSpec: z.boolean().optional(),
    kind: workoutKindSchema.optional(),
    executionStyle: z.enum(["sets", "circuit"]).optional(),
    rounds: z.number().int().min(1).max(20).optional(),
    familyId: z.string().max(128).nullable().optional(),
    variants: z.array(routineVariantInputSchema).max(12).optional(),
    orderIndex: z.number().int().min(0).optional(),
    exercises: z.array(workoutTemplateExerciseSchema).max(40).optional(),
    customWarmup: z.array(warmupStepInputSchema).max(20).nullable().optional(),
    warmupMode: warmupModeSchema.nullable().optional(),
    globalWarmup: z.array(warmupStepInputSchema).max(20).nullable().optional(),
    warmupSteps: z.array(warmupStepInputSchema).max(20).optional(),
    steps: z.array(warmupStepInputSchema).max(20).optional(),
    archived: z.boolean().optional(),
    templateId: z.string().min(1).max(128).optional(),
    templateName: z.string().trim().min(1).max(120).optional(),
    warmedUp: z.boolean().optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    gentle: z.boolean().optional(),
    syncLinkedHabit: z.boolean().optional(),
    startedAt: z.string().datetime({ offset: true }).optional(),
    finishedAt: z.string().datetime({ offset: true }).optional(),
    entries: z.array(sessionEntryInputSchema).max(40).optional(),
    bodyFeelAfter: bodyFeelAfterSchema.optional(),
    note: z.string().trim().max(1000).optional(),
    muscle: muscleGroupSchema.optional(),
    status: muscleFeelStatusSchema.optional(),
    title: z.string().trim().min(1).max(140).optional(),
    category: trainingWikiCategorySchema.optional(),
    content: z.string().max(12000).optional(),
    pinned: z.boolean().optional(),
    schedulingMode: schedulingModeSchema.optional(),
    rotationMode: schedulingModeSchema.optional(),
    nextTemplateId: z.string().min(1).max(128).nullable().optional(),
    bodyModel: z.enum(["male", "female"]).optional(),
    contextNote: z.string().trim().max(600).optional(),
    dailyWellbeing: dailyWellbeingSchema.nullable().optional(),
    config: timerPresetConfigSchema.optional(),
    delete: z.boolean().optional(),
    confirm: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.action || v.target), { message: "ACTION_OR_TARGET_REQUIRED" });

export type TrainingMutateArgs = z.infer<typeof trainingMutateArgsSchema>;
