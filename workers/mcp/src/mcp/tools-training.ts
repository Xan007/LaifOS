import { liveTools } from "./tools-training-live.ts";
import {
  BUILT_IN_MOTION_CATALOG,
  calisthenicsExerciseSchema,
  computeExerciseHistory,
  computeMuscleReadiness,
  computeProgressionSuggestions,
  computeWeeklyPatternBalance,
  muscleFeelLogSchema,
  pickNextSession,
  resolveExerciseMotionStatus,
  resolveTodayWellbeing,
  resolveWarmupForRoutine,
  savedWorkoutTimerSchema,
  trainingSettingsSchema,
  trainingWikiNoteSchema,
  workoutSessionSchema,
  workoutTemplateSchema,
  type TrainingSettings,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";
import { executeTrainingMutate } from "./tools-training-mutate.ts";
import {
  TRAINING_MUTATE_INPUT_SCHEMA,
  TRAINING_WARMUP_INPUT_SCHEMA,
  trainingMutateArgsSchema,
  trainingWarmupArgsSchema,
} from "./tools-training-schema.ts";

export { trainingMutateArgsSchema, type TrainingMutateArgs } from "./tools-training-schema.ts";

export const TRAINING_TOOLS: readonly McpToolDef[] = [
  ...liveTools,
  {
    name: "laifos_training_get",
    description:
      "Obtiene el estado completo de Entreno: mapa de fatiga muscular, balance semanal, siguiente rutina, calentamiento global, ejercicios (con motionStatus: builtin|custom|none y builtInMotionId), builtInMotionCatalog (los 44 ejercicios ya animados de fábrica), rutinas con su effectiveWarmup, últimas sesiones, sugerencias de progresión, timers, apuntes y ajustes.",
    action: "read",
    entityType: "training_session",
    inputSchema: {
      type: "object",
      properties: {
        exerciseId: { type: "string", description: "Opcional: ID de ejercicio para incluir su curva de progreso y récords." },
      },
    },
    execute: async (repo, rawArgs) => {
      const { exerciseId } = z.object({ exerciseId: z.string().min(1).max(128).optional() }).strict().parse(rawArgs ?? {});
      const [exList, tplList, sesList, feelList, wikiList, cfg, timerList] = await Promise.all([
        repo.list("training_exercise", calisthenicsExerciseSchema),
        repo.list("training_template", workoutTemplateSchema),
        repo.list("training_session", workoutSessionSchema),
        repo.list("muscle_feel_log", muscleFeelLogSchema),
        repo.list("training_wiki", trainingWikiNoteSchema),
        repo.get("training_settings", trainingSettingsSchema, "training-settings"),
        repo.list("training_timer", savedWorkoutTimerSchema),
      ]);
      const exercises = exList.map((e) => ({
        ...e.data,
        ...resolveExerciseMotionStatus(e.data),
      }));
      const templatesRaw = tplList.map((t) => t.data).sort((a, b) => a.orderIndex - b.orderIndex);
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

      const templates = templatesRaw.map((tpl) => {
        const resolved = resolveWarmupForRoutine(tpl, settings, exercises);
        return {
          ...tpl,
          effectiveWarmup: {
            source: resolved.source,
            totalSeconds: resolved.totalSeconds,
            steps: resolved.steps,
          },
        };
      });

      const muscleReadiness = computeMuscleReadiness(sessions, exercises, feelLogs);
      const nextSession = pickNextSession(templatesRaw, sessions, exercises, muscleReadiness, settings);
      const weeklyBalance = computeWeeklyPatternBalance(sessions, exercises);
      const todayWellbeing = resolveTodayWellbeing(settings);

      const latestStrength = sessions.find((s) => s.kind !== "mobility");
      const latestTpl = latestStrength?.templateId
        ? templatesRaw.find((t) => t.id === latestStrength.templateId)
        : undefined;
      const progressionSuggestions = latestStrength
        ? computeProgressionSuggestions({
            session: latestStrength,
            template: latestTpl,
            exercises,
            priorSessions: sessions.filter((s) => s.id !== latestStrength.id),
          })
        : [];

      return {
        muscleReadiness,
        weeklyBalance,
        nextSession,
        todayWellbeing,
        globalWarmup: settings.globalWarmup ?? [],
        settings,
        exercises,
        builtInMotionCatalog: BUILT_IN_MOTION_CATALOG,
        templates,
        recentSessions: sessions.slice(0, 5),
        progressionSuggestions,
        wikiNotes,
        savedTimers: timerList.map((t) => t.data),
        ...(exerciseId ? { exerciseProgress: computeExerciseHistory(exerciseId, sessions) } : {}),
      };
    },
  },
  {
    name: "laifos_training_warmup",
    description:
      "Configura o borra el calentamiento guiado por tiempo (global para todas las rutinas o específico de una rutina). Los pasos solo requieren name y durationSeconds (id se genera solo).",
    action: "write",
    destructive: true,
    idempotent: true,
    entityType: "training_settings",
    inputSchema: TRAINING_WARMUP_INPUT_SCHEMA,
    execute: async (repo, rawArgs) => {
      const parsed = trainingWarmupArgsSchema.parse(rawArgs);
      const action =
        parsed.scope === "routine"
          ? parsed.operation === "clear"
            ? "clear_routine_warmup"
            : "set_routine_warmup"
          : parsed.operation === "clear"
            ? "clear_global_warmup"
            : "set_global_warmup";
      return executeTrainingMutate(repo, {
        action,
        routineId: parsed.routineId,
        warmupMode: parsed.warmupMode,
        steps: parsed.steps,
      });
    },
  },
  {
    name: "laifos_training_mutate",
    description:
      "Gestiona Entreno: calentamientos global y por rutina (set/clear_global_warmup, set/clear_routine_warmup), rutinas (create/update/delete_routine con kind, groupId, repRangeMin/Max, tempo), ejercicios (create/update/delete_exercise con motionSpec opcional para animar cualquier ejercicio no cubierto por builtInMotionCatalog, limpiando referencias huérfanas al borrar), sesiones e historial, sensaciones musculares, ajustes, timers y apuntes. Antes de animar, revisa builtInMotionCatalog; si no existe ahí o motionStatus='none', envía motionSpec (puedes añadir props libres custom y tether anclados a articulaciones).",
    action: "write",
    entityType: "training_exercise",
    inputSchema: TRAINING_MUTATE_INPUT_SCHEMA,
    execute: async (repo, rawArgs) => {
      const args = trainingMutateArgsSchema.parse(rawArgs);
      return executeTrainingMutate(repo, args);
    },
  },
];
