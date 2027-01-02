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
import { TRAINING_ANIMATION_TOOL } from "./tools-training-animation.ts";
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
  TRAINING_ANIMATION_TOOL,
  {
    name: "laifos_training_get",
    description:
      "Obtiene el estado completo de Entreno: mapa de fatiga muscular, balance semanal, siguiente rutina, calentamiento global, ejercicios (con motionStatus: builtin|custom|none y builtInMotionId), builtInMotionCatalog (los 44 ejercicios ya animados de fábrica), rutinas con su effectiveWarmup y variantes por familyId, últimas sesiones, sugerencias de progresión, timers, apuntes y ajustes.",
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
      "Gestiona Entreno: calentamientos global y por rutina, rutinas (create/update/delete_routine con familyId, variants[] para crear variantes hermanas y exercises[i].motionSpec opcional por variante), ejercicios (create/update/delete_exercise con motionSpec opcional validado y normalizado), sesiones e historial (log_session y update_session aceptan fecha civil pasada en date, gentle:true para hoja mínima y syncLinkedHabit para sincronizar automáticamente con hábitos vinculados), sensaciones musculares, ajustes, timers y apuntes. Flujo recomendado para animaciones: 1) reutiliza builtInMotionCatalog si ya existe (omite motionSpec); 2) para ejercicios nuevos o variantes con otro equipo, consulta y valida primero con laifos_training_animation usando props nativos.",
    action: "write",
    entityType: "training_exercise",
    inputSchema: TRAINING_MUTATE_INPUT_SCHEMA,
    execute: async (repo, rawArgs) => {
      const args = trainingMutateArgsSchema.parse(rawArgs);
      return executeTrainingMutate(repo, args);
    },
  },
];
