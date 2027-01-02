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
import { EXERCISE_MOTION_SPEC_JSON_SCHEMA } from "./tools-training-motion-schema.ts";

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

export const TRAINING_MUTATE_ACTIONS = [
  "set_global_warmup", "clear_global_warmup", "set_routine_warmup", "clear_routine_warmup",
  "create_routine", "update_routine", "delete_routine",
  "create_exercise", "update_exercise", "delete_exercise",
  "log_session", "update_session", "delete_session", "clear_training_history",
  "log_muscle_feel", "update_settings", "save_timer", "delete_timer",
  "create_note", "update_note", "delete_note",
] as const;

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
    familyId: z.string().min(1).max(128).nullable().optional(),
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

const WARMUP_STEPS_JSON_SCHEMA = {
  type: "array",
  items: {
    type: "object",
    required: ["name", "durationSeconds"],
    properties: {
      id: { type: "string", description: "Opcional: se genera automáticamente si se omite." },
      name: { type: "string" },
      durationSeconds: { type: "integer", minimum: 5, maximum: 600 },
      cue: { type: "string" },
      transitionSeconds: { type: "integer", minimum: 0, maximum: 60 },
    },
  },
};

export const TRAINING_WARMUP_INPUT_SCHEMA = {
  type: "object",
  required: ["scope", "operation"],
  properties: {
    scope: { type: "string", enum: ["global", "routine"], description: "global (todas las rutinas) o routine (rutina específica)." },
    operation: { type: "string", enum: ["set", "clear"], description: "set para guardar pasos o clear para borrar y volver al respaldo." },
    routineId: { type: "string", description: "Requerido cuando scope='routine'." },
    warmupMode: { type: "string", enum: ["auto", "global", "custom"] },
    steps: WARMUP_STEPS_JSON_SCHEMA,
  },
};

export const TRAINING_MUTATE_INPUT_SCHEMA = {
  type: "object",
  properties: {
    action: {
      type: "string",
      enum: [...TRAINING_MUTATE_ACTIONS],
      description:
        "Acción CRUD explícita: set/clear_global_warmup, set/clear_routine_warmup, create/update/delete_routine, create/update/delete_exercise, log/update/delete_session, clear_training_history (confirm:true), log_muscle_feel, update_settings, save/delete_timer, create/update/delete_note.",
    },
    target: {
      type: "string",
      enum: ["exercise", "template", "session", "muscle_feel", "wiki_note", "settings", "timer", "warmup", "history"],
      description: "Entidad objetivo (alternativa compatible cuando no se pasa action).",
    },
    scope: { type: "string", enum: ["global", "routine"] },
    operation: { type: "string", enum: ["set", "clear"] },
    id: { type: "string" },
    routineId: { type: "string" },
    exerciseId: { type: "string" },
    sessionId: { type: "string" },
    name: { type: "string" },
    alias: { type: "string" },
    pattern: { type: "string" },
    mode: { type: "string" },
    equipment: { type: "string", description: "Equipo del ejercicio." },
    availableEquipment: { type: "array", items: { type: "string" }, description: "Equipos permanentes disponibles en settings." },
    todayEquipment: { type: "array", items: { type: "string" }, description: "Filtro temporal de equipo disponible hoy." },
    primaryMuscles: { type: "array", items: { type: "string" } },
    secondaryMuscles: { type: "array", items: { type: "string" } },
    cue: { type: "string" },
    notes: { type: "string" },
    easierId: { type: "string" },
    harderId: { type: "string" },
    motionSpec: EXERCISE_MOTION_SPEC_JSON_SCHEMA,
    clearMotionSpec: {
      type: "boolean",
      description: "Envía true en update_exercise para quitar la animación personalizada y volver a la de fábrica si existe.",
    },
    kind: { type: "string", enum: ["strength", "mobility"] },
    executionStyle: { type: "string", enum: ["sets", "circuit"], description: "sets (Uno a uno) o circuit (Rotando en vueltas)." },
    rounds: { type: "integer", minimum: 1, maximum: 20, description: "Ajusta de una vez el número de vueltas/series (1-20) de todos los ejercicios de la rutina." },
    familyId: {
      type: "string",
      description: "Para crear una variante (ej. 'Empuje (Casa)' vs 'Empuje (Universidad)'), usa el familyId o id de la rutina original.",
    },
    orderIndex: { type: "integer", minimum: 0 },
    exercises: {
      type: "array",
      items: {
        type: "object",
        required: ["exerciseId"],
        properties: {
          exerciseId: { type: "string" },
          targetSets: { type: "integer", minimum: 1 },
          targetRepsOrSec: { type: "integer", minimum: 1 },
          restSeconds: { type: "integer", minimum: 0 },
          repRangeMin: { type: "integer", minimum: 1 },
          repRangeMax: { type: "integer", minimum: 1 },
          tempo: { type: "string" },
          note: { type: "string" },
          groupId: { type: "string" },
          motionSpec: EXERCISE_MOTION_SPEC_JSON_SCHEMA,
        },
      },
    },
    steps: WARMUP_STEPS_JSON_SCHEMA,
    warmupSteps: WARMUP_STEPS_JSON_SCHEMA,
    customWarmup: WARMUP_STEPS_JSON_SCHEMA,
    globalWarmup: WARMUP_STEPS_JSON_SCHEMA,
    warmupMode: { type: "string", enum: ["auto", "global", "custom"] },
    archived: { type: "boolean" },
    templateId: { type: "string" },
    templateName: { type: "string", description: "Opcional en sesiones libres (por defecto 'Sesión libre')." },
    warmedUp: { type: "boolean" },
    startedAt: { type: "string" },
    finishedAt: { type: "string" },
    entries: {
      type: "array",
      items: {
        type: "object",
        required: ["sets"],
        properties: {
          exerciseId: { type: "string" },
          exerciseName: { type: "string" },
          pattern: { type: "string" },
          primaryMuscles: { type: "array", items: { type: "string" } },
          secondaryMuscles: { type: "array", items: { type: "string" } },
          loadNote: { type: "string" },
          exerciseNote: { type: "string" },
          effort: { type: "string", enum: ["easy", "target", "failure"] },
          sets: {
            type: "array",
            items: {
              type: "object",
              required: ["repsOrSec", "completed"],
              properties: {
                repsOrSec: { type: "number" },
                completed: { type: "boolean" },
                effort: { type: "string", enum: ["easy", "good", "hard"] },
                loadNote: { type: "string" },
              },
            },
          },
        },
      },
    },
    bodyFeelAfter: { type: "string", enum: ["energized", "good", "tired", "drained"] },
    note: { type: "string" },
    muscle: { type: "string" },
    status: { type: "string", enum: ["fresh", "sore", "tired", "pain"] },
    title: { type: "string" },
    category: { type: "string", enum: ["routines", "muscles", "progression", "recovery", "personal"] },
    content: { type: "string" },
    pinned: { type: "boolean" },
    schedulingMode: { type: "string", enum: ["rotation", "free"] },
    rotationMode: { type: "string", enum: ["rotation", "free"] },
    nextTemplateId: { type: "string" },
    bodyModel: { type: "string", enum: ["male", "female"] },
    contextNote: { type: "string" },
    dailyWellbeing: { type: "object", required: ["date", "status"], properties: { date: { type: "string" }, status: { type: "string", enum: ["normal", "light", "rest"] } } },
    config: { type: "object", properties: { mode: { type: "string" }, workSeconds: { type: "number" }, restSeconds: { type: "number" }, rounds: { type: "number" }, prepSeconds: { type: "number" } } },
    mediaLinks: { type: "array", items: { type: "object", required: ["id", "url", "platform"], properties: { id: { type: "string" }, url: { type: "string" }, platform: { type: "string", enum: ["youtube", "instagram", "tiktok", "other"] }, title: { type: "string" } } } },
    delete: { type: "boolean" },
    confirm: { type: "boolean", description: "Requerido en true para clear_training_history." },
  },
};
