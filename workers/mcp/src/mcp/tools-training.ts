import {
  bodyFeelAfterSchema,
  calisthenicsExerciseSchema,
  computeExerciseHistory,
  computeMuscleReadiness,
  computeWeeklyPatternBalance,
  exerciseModeSchema,
  movementPatternSchema,
  muscleFeelLogSchema,
  muscleFeelStatusSchema,
  muscleGroupSchema,
  pickNextSession,
  savedWorkoutTimerSchema,
  schedulingModeSchema,
  timerPresetConfigSchema,
  trainingEquipmentSchema,
  trainingMediaLinkSchema,
  trainingSettingsSchema,
  trainingWikiCategorySchema,
  trainingWikiNoteSchema,
  workoutEntryLogSchema,
  workoutKindSchema,
  workoutSessionSchema,
  workoutTemplateExerciseSchema,
  workoutTemplateSchema,
  type TrainingSettings,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";
import { executeTrainingMutate } from "./tools-training-mutate.ts";

export const trainingMutateArgsSchema = z.discriminatedUnion("target", [
  z.object({
    target: z.literal("exercise"),
    id: z.string().min(1).max(128).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    alias: z.string().trim().max(120).optional(),
    pattern: movementPatternSchema.optional(),
    mode: exerciseModeSchema.optional(),
    equipment: trainingEquipmentSchema.optional(),
    primaryMuscles: z.array(muscleGroupSchema).max(6).optional(),
    secondaryMuscles: z.array(muscleGroupSchema).max(8).optional(),
    cue: z.string().trim().max(220).optional(),
    notes: z.string().trim().max(4000).optional(),
    mediaLinks: z.array(trainingMediaLinkSchema).max(12).optional(),
    easierId: z.string().min(1).max(128).optional(),
    harderId: z.string().min(1).max(128).optional(),
    delete: z.boolean().optional(),
  }),
  z.object({
    target: z.literal("template"),
    id: z.string().min(1).max(128).optional(),
    name: z.string().trim().min(1).max(120).optional(),
    kind: workoutKindSchema.optional(),
    executionStyle: z.enum(["sets", "circuit"]).optional(),
    orderIndex: z.number().int().min(0).optional(),
    exercises: z.array(workoutTemplateExerciseSchema).max(40).optional(),
    notes: z.string().trim().max(4000).optional(),
    mediaLinks: z.array(trainingMediaLinkSchema).max(12).optional(),
    archived: z.boolean().optional(),
    delete: z.boolean().optional(),
  }),
  z.object({
    target: z.literal("session"),
    id: z.string().min(1).max(128).optional(),
    templateId: z.string().min(1).max(128).optional(),
    templateName: z.string().trim().min(1).max(120),
    kind: workoutKindSchema.optional(),
    warmedUp: z.boolean().optional(),
    startedAt: z.string().datetime({ offset: true }).optional(),
    finishedAt: z.string().datetime({ offset: true }).optional(),
    entries: z.array(workoutEntryLogSchema).max(40),
    bodyFeelAfter: bodyFeelAfterSchema.optional(),
    note: z.string().trim().max(1000).optional(),
  }),
  z.object({
    target: z.literal("muscle_feel"),
    muscle: muscleGroupSchema,
    status: muscleFeelStatusSchema,
    note: z.string().trim().max(400).optional(),
  }),
  z.object({
    target: z.literal("wiki_note"),
    id: z.string().min(1).max(128).optional(),
    title: z.string().trim().min(1).max(140).optional(),
    category: trainingWikiCategorySchema.optional(),
    content: z.string().max(12000).optional(),
    mediaLinks: z.array(trainingMediaLinkSchema).max(12).optional(),
    pinned: z.boolean().optional(),
    delete: z.boolean().optional(),
  }),
  z.object({
    target: z.literal("settings"),
    equipment: z.array(trainingEquipmentSchema).optional(),
    schedulingMode: schedulingModeSchema.optional(),
    nextTemplateId: z.string().min(1).max(128).nullable().optional(),
    bodyModel: z.enum(["male", "female"]).optional(),
    contextNote: z.string().trim().max(600).optional(),
  }),
  z.object({
    target: z.literal("timer"),
    id: z.string().min(1).max(128).optional(),
    name: z.string().trim().min(1).max(80).optional(),
    config: timerPresetConfigSchema.optional(),
    delete: z.boolean().optional(),
  }),
]);

export type TrainingMutateArgs = z.infer<typeof trainingMutateArgsSchema>;

export const TRAINING_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_training_get",
    description:
      "Obtiene el estado completo de Entreno: mapa de fatiga muscular, balance semanal de patrones, siguiente rutina, ejercicios personales, rutinas (fuerza y movilidad), últimas 5 sesiones, wiki y ajustes. Opcionalmente recibe exerciseId para resumir progreso del ejercicio.",
    action: "read",
    entityType: "training_session",
    inputSchema: {
      type: "object",
      properties: {
        exerciseId: { type: "string", description: "Opcional: ID de ejercicio para incluir su curva de progreso y récords." },
      },
    },
    execute: async (repo, rawArgs) => {
      const parsedArgs = z
        .object({ exerciseId: z.string().min(1).max(128).optional() })
        .safeParse(rawArgs ?? {});
      const exerciseId = parsedArgs.success ? parsedArgs.data.exerciseId : undefined;
      const [exList, tplList, sesList, feelList, wikiList, cfg, timerList] = await Promise.all([
        repo.list("training_exercise", calisthenicsExerciseSchema),
        repo.list("training_template", workoutTemplateSchema),
        repo.list("training_session", workoutSessionSchema),
        repo.list("muscle_feel_log", muscleFeelLogSchema),
        repo.list("training_wiki", trainingWikiNoteSchema),
        repo.get("training_settings", trainingSettingsSchema, "training-settings"),
        repo.list("training_timer", savedWorkoutTimerSchema),
      ]);
      const exercises = exList.map((e) => e.data);
      const templates = tplList.map((t) => t.data).sort((a, b) => a.orderIndex - b.orderIndex);
      const sessions = sesList
        .map((s) => s.data)
        .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));
      const feelLogs = feelList
        .map((f) => f.data)
        .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt));
      const wikiNotes = wikiList.map((w) => w.data);
      const settings: TrainingSettings = cfg?.data ?? {
        id: "training-settings",
        equipment: ["none"],
        schedulingMode: "rotation",
        bodyModel: "male",
        updatedAt: new Date().toISOString(),
      };
      const muscleReadiness = computeMuscleReadiness(sessions, exercises, feelLogs);
      const nextSession = pickNextSession(templates, sessions, exercises, muscleReadiness, settings);
      const weeklyBalance = computeWeeklyPatternBalance(sessions, exercises);
      return {
        muscleReadiness,
        weeklyBalance,
        nextSession,
        settings,
        exercises,
        templates,
        recentSessions: sessions.slice(0, 5),
        wikiNotes,
        savedTimers: timerList.map((t) => t.data),
        ...(exerciseId ? { exerciseProgress: computeExerciseHistory(exerciseId, sessions) } : {}),
      };
    },
  },
  {
    name: "laifos_training_mutate",
    description:
      "Crea, edita o borra ejercicios, rutinas, notas de la wiki, sensaciones musculares, sesiones o ajustes de calistenia en la bóveda cifrada.",
    action: "write",
    entityType: "training_exercise",
    inputSchema: {
      type: "object",
      required: ["target"],
      properties: {
        target: {
          type: "string",
          enum: ["exercise", "template", "session", "muscle_feel", "wiki_note", "settings", "timer"],
        },
      },
      additionalProperties: true,
    },
    execute: async (repo, rawArgs) => {
      const args = trainingMutateArgsSchema.parse(rawArgs);
      return executeTrainingMutate(repo, args);
    },
  },
];
