import { z } from "zod";
import { idSchema, isoTimestampSchema } from "./common.ts";
import { exerciseEffortSchema, warmupModeSchema, warmupStepSchema } from "./training-warmup.ts";

export const MUSCLE_GROUPS = [
  "chest",
  "deltoids",
  "triceps",
  "upper-back",
  "trapezius",
  "biceps",
  "forearm",
  "lower-back",
  "abs",
  "obliques",
  "gluteal",
  "quadriceps",
  "hamstring",
  "calves",
] as const;

export const muscleGroupSchema = z.enum(MUSCLE_GROUPS);
export type MuscleGroup = z.infer<typeof muscleGroupSchema>;

export const MUSCLE_LABELS_ES: Record<MuscleGroup, string> = {
  chest: "Pecho",
  deltoids: "Hombros",
  triceps: "Tríceps",
  "upper-back": "Espalda alta",
  trapezius: "Trapecio",
  biceps: "Bíceps",
  forearm: "Antebrazo",
  "lower-back": "Zona lumbar",
  abs: "Abdomen",
  obliques: "Oblicuos",
  gluteal: "Glúteos",
  quadriceps: "Cuádriceps",
  hamstring: "Isquios",
  calves: "Gemelos",
};

export const MUSCLE_SIDES: Record<MuscleGroup, "front" | "back" | "both"> = {
  chest: "front",
  deltoids: "both",
  triceps: "back",
  "upper-back": "back",
  trapezius: "both",
  biceps: "front",
  forearm: "both",
  "lower-back": "back",
  abs: "front",
  obliques: "front",
  gluteal: "back",
  quadriceps: "front",
  hamstring: "back",
  calves: "both",
};

export const MOVEMENT_PATTERNS = [
  "push_h",
  "push_v",
  "pull_v",
  "pull_h",
  "legs",
  "core",
  "mobility",
  "other",
] as const;
export const movementPatternSchema = z.enum(MOVEMENT_PATTERNS);
export type MovementPattern = z.infer<typeof movementPatternSchema>;

export const MOVEMENT_PATTERN_LABELS_ES: Record<MovementPattern, string> = {
  push_h: "Empuje horizontal",
  push_v: "Empuje vertical",
  pull_v: "Tirón vertical",
  pull_h: "Tirón horizontal",
  legs: "Piernas",
  core: "Core",
  mobility: "Movilidad",
  other: "Otro",
};

export const TRAINING_EQUIPMENT = [
  "none",
  "pullup_bar",
  "rings",
  "parallettes",
  "wall_bench",
  "bands",
  "jump_rope",
  "other",
] as const;
export const trainingEquipmentSchema = z.enum(TRAINING_EQUIPMENT);
export type TrainingEquipment = z.infer<typeof trainingEquipmentSchema>;

export const TRAINING_EQUIPMENT_LABELS_ES: Record<TrainingEquipment, string> = {
  none: "Solo suelo",
  pullup_bar: "Barra",
  rings: "Anillas",
  parallettes: "Paralelas",
  wall_bench: "Banco o pared",
  bands: "Bandas",
  jump_rope: "Cuerda",
  other: "Otro",
};

export const TRAINING_MEDIA_PLATFORMS = ["youtube", "instagram", "tiktok", "other"] as const;
export const trainingMediaPlatformSchema = z.enum(TRAINING_MEDIA_PLATFORMS);
export type TrainingMediaPlatform = z.infer<typeof trainingMediaPlatformSchema>;

export const trainingMediaLinkSchema = z.object({
  id: idSchema,
  url: z
    .string()
    .trim()
    .url()
    .refine((value) => {
      try {
        const parsed = new URL(value);
        return parsed.protocol === "https:";
      } catch {
        return false;
      }
    }, "Solo se permiten enlaces https://"),
  platform: trainingMediaPlatformSchema,
  title: z.string().trim().max(160).optional(),
});
export type TrainingMediaLink = z.infer<typeof trainingMediaLinkSchema>;

export const exerciseModeSchema = z.enum(["reps", "hold"]);
export type ExerciseMode = z.infer<typeof exerciseModeSchema>;

export const calisthenicsExerciseSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1).max(120),
  alias: z.string().trim().max(120).optional(),
  pattern: movementPatternSchema.default("other"),
  mode: exerciseModeSchema.default("reps"),
  equipment: trainingEquipmentSchema.default("none"),
  primaryMuscles: z.array(muscleGroupSchema).max(6).default([]),
  secondaryMuscles: z.array(muscleGroupSchema).max(8).default([]),
  cue: z.string().trim().max(220).optional(),
  notes: z.string().trim().max(4000).optional(),
  mediaLinks: z.array(trainingMediaLinkSchema).max(12).default([]),
  easierId: idSchema.optional(),
  harderId: idSchema.optional(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});
export type CalisthenicsExercise = z.infer<typeof calisthenicsExerciseSchema>;

export const workoutTemplateExerciseSchema = z.object({
  exerciseId: idSchema,
  targetSets: z.number().int().min(1).max(20).default(3),
  targetRepsOrSec: z.number().int().min(1).max(600).default(8),
  restSeconds: z.number().int().min(0).max(600).default(90),
  repRangeMin: z.number().int().min(1).max(600).optional(),
  repRangeMax: z.number().int().min(1).max(600).optional(),
  tempo: z.string().trim().max(24).optional(),
  note: z.string().trim().max(300).optional(),
  groupId: z.string().trim().min(1).max(64).optional(),
});
export type WorkoutTemplateExercise = z.infer<typeof workoutTemplateExerciseSchema>;

export const workoutKindSchema = z.enum(["strength", "mobility"]);
export type WorkoutKind = z.infer<typeof workoutKindSchema>;

export const workoutTemplateSchema = z.object({
  id: idSchema,
  name: z.string().trim().min(1).max(120),
  kind: workoutKindSchema.optional(),
  orderIndex: z.number().int().min(0).default(0),
  exercises: z.array(workoutTemplateExerciseSchema).max(40).default([]),
  notes: z.string().trim().max(4000).optional(),
  mediaLinks: z.array(trainingMediaLinkSchema).max(12).default([]),
  executionStyle: z.enum(["sets", "circuit"]).default("sets").optional(),
  customWarmup: z.array(warmupStepSchema).max(20).optional(),
  warmupMode: warmupModeSchema.optional(),
  archived: z.boolean().default(false),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});
export type WorkoutTemplate = z.infer<typeof workoutTemplateSchema>;

export const setEffortSchema = z.enum(["easy", "good", "hard"]);
export type SetEffort = z.infer<typeof setEffortSchema>;

export const workoutSetLogSchema = z.object({
  repsOrSec: z.number().int().min(0).max(3600),
  completed: z.boolean(),
  effort: setEffortSchema.optional(),
  loadNote: z.string().trim().max(120).optional(),
});
export type WorkoutSetLog = z.infer<typeof workoutSetLogSchema>;

export const workoutEntryLogSchema = z.object({
  exerciseId: idSchema,
  exerciseName: z.string().trim().max(120).optional(),
  loadNote: z.string().trim().max(120).optional(),
  exerciseNote: z.string().trim().max(400).optional(),
  effort: exerciseEffortSchema.optional(),
  sets: z.array(workoutSetLogSchema).max(30),
});
export type WorkoutEntryLog = z.infer<typeof workoutEntryLogSchema>;

export const bodyFeelAfterSchema = z.enum(["energized", "good", "tired", "drained"]);
export type BodyFeelAfter = z.infer<typeof bodyFeelAfterSchema>;

export const workoutSessionSchema = z.object({
  id: idSchema,
  templateId: idSchema.optional(),
  templateName: z.string().trim().min(1).max(120),
  kind: workoutKindSchema.optional(),
  warmedUp: z.boolean().optional(),
  startedAt: isoTimestampSchema,
  finishedAt: isoTimestampSchema,
  entries: z.array(workoutEntryLogSchema).max(40),
  bodyFeelAfter: bodyFeelAfterSchema.optional(),
  note: z.string().trim().max(1000).optional(),
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});
export type WorkoutSession = z.infer<typeof workoutSessionSchema>;

export const muscleFeelStatusSchema = z.enum(["fresh", "sore", "tired", "pain"]);
export type MuscleFeelStatus = z.infer<typeof muscleFeelStatusSchema>;

export const muscleFeelLogSchema = z.object({
  id: idSchema,
  muscle: muscleGroupSchema,
  status: muscleFeelStatusSchema,
  note: z.string().trim().max(400).optional(),
  recordedAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});
export type MuscleFeelLog = z.infer<typeof muscleFeelLogSchema>;

export const TRAINING_WIKI_CATEGORIES = [
  "routines",
  "muscles",
  "progression",
  "recovery",
  "personal",
] as const;
export const trainingWikiCategorySchema = z.enum(TRAINING_WIKI_CATEGORIES);
export type TrainingWikiCategory = z.infer<typeof trainingWikiCategorySchema>;

export const TRAINING_WIKI_CATEGORY_LABELS_ES: Record<TrainingWikiCategory, string> = {
  routines: "Rutinas",
  muscles: "Músculos",
  progression: "Progresiones",
  recovery: "Descanso",
  personal: "Mis notas",
};

export const trainingWikiNoteSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1).max(140),
  category: trainingWikiCategorySchema.default("personal"),
  content: z.string().max(12000).default(""),
  mediaLinks: z.array(trainingMediaLinkSchema).max(12).default([]),
  pinned: z.boolean().default(false),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});
export type TrainingWikiNote = z.infer<typeof trainingWikiNoteSchema>;

export const schedulingModeSchema = z.enum(["rotation", "free"]);
export type SchedulingMode = z.infer<typeof schedulingModeSchema>;

export const dailyWellbeingStatusSchema = z.enum(["normal", "light", "rest"]);
export type DailyWellbeingStatus = z.infer<typeof dailyWellbeingStatusSchema>;

export const dailyWellbeingSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: dailyWellbeingStatusSchema,
});
export type DailyWellbeing = z.infer<typeof dailyWellbeingSchema>;

export const trainingSettingsSchema = z.object({
  id: z.literal("training-settings"),
  equipment: z.array(trainingEquipmentSchema).default(["none"]),
  schedulingMode: schedulingModeSchema.default("rotation"),
  nextTemplateId: idSchema.nullable().optional(),
  linkedHabitId: idSchema.optional(),
  bodyModel: z.enum(["male", "female"]).default("male"),
  contextNote: z.string().trim().max(600).optional(),
  dailyWellbeing: dailyWellbeingSchema.nullable().optional(),
  todayEquipment: z.array(trainingEquipmentSchema).nullable().optional(),
  globalWarmup: z.array(warmupStepSchema).max(20).optional(),
  wikiSeeded: z.boolean().optional(),
  updatedAt: isoTimestampSchema,
});
export type TrainingSettings = z.infer<typeof trainingSettingsSchema>;
export * from "./training-timer.ts";
export * from "./training-warmup.ts";
