import {
  calisthenicsExerciseSchema,
  defaultMusclesForPattern,
  normalizeSupersetGroups,
  trainingSettingsSchema,
  validateMotionSpec,
  workoutTemplateSchema,
  type ExerciseMotionSpec,
  type MotionDiagnostic,
  type TrainingSettings,
  type WarmupStep,
  type WorkoutEntryLog,
  type WorkoutTemplateExercise,
} from "@laifos/core";
import type { McpVaultRepo } from "../vault/mcp-repo.ts";
import type { SessionEntryInput, WarmupStepInput } from "./tools-training-schema.ts";

export function normalizeSessionEntries(entries: readonly SessionEntryInput[]): WorkoutEntryLog[] {
  return entries.map((entry) => {
    const exerciseId = entry.exerciseId?.trim() || `adhoc-${crypto.randomUUID()}`;
    const hasExplicitMuscles = Boolean(entry.primaryMuscles?.length || entry.secondaryMuscles?.length);
    const derived = !hasExplicitMuscles && entry.pattern ? defaultMusclesForPattern(entry.pattern) : undefined;
    return {
      exerciseId,
      exerciseName: entry.exerciseName,
      pattern: entry.pattern,
      primaryMuscles: entry.primaryMuscles ?? (derived?.primary.length ? derived.primary : undefined),
      secondaryMuscles: entry.secondaryMuscles ?? (derived?.secondary.length ? derived.secondary : undefined),
      loadNote: entry.loadNote,
      exerciseNote: entry.exerciseNote,
      effort: entry.effort,
      sets: entry.sets,
    };
  });
}

export function normalizeWarmupSteps(steps: readonly WarmupStepInput[] | null | undefined): WarmupStep[] | undefined {
  if (!steps || steps.length === 0) return undefined;
  return steps.map((s) => ({
    id: s.id?.trim() || crypto.randomUUID(),
    name: s.name.trim(),
    durationSeconds: Math.max(5, Math.min(600, Math.round(s.durationSeconds))),
    cue: s.cue?.trim() || undefined,
    transitionSeconds: s.transitionSeconds,
  }));
}

export async function loadOrDefaultSettings(repo: McpVaultRepo, now: string): Promise<{ version: number; data: TrainingSettings }> {
  const existing = await repo.get("training_settings", trainingSettingsSchema, "training-settings");
  if (existing) return { version: existing.version, data: existing.data };
  return {
    version: 0,
    data: {
      id: "training-settings",
      equipment: ["none"],
      schedulingMode: "rotation",
      bodyModel: "male",
      updatedAt: now,
    },
  };
}

export async function cleanupDeletedExerciseRefs(repo: McpVaultRepo, exerciseId: string, now: string): Promise<void> {
  const [allExercises, allTemplates] = await Promise.all([
    repo.list("training_exercise", calisthenicsExerciseSchema),
    repo.list("training_template", workoutTemplateSchema),
  ]);

  for (const ex of allExercises) {
    if (ex.data.id === exerciseId) continue;
    if (ex.data.easierId !== exerciseId && ex.data.harderId !== exerciseId) continue;
    const cleaned = {
      ...ex.data,
      easierId: ex.data.easierId === exerciseId ? undefined : ex.data.easierId,
      harderId: ex.data.harderId === exerciseId ? undefined : ex.data.harderId,
      updatedAt: now,
    };
    await repo.put("training_exercise", calisthenicsExerciseSchema, cleaned, { baseVersion: ex.version, updatedAt: now });
  }

  for (const tpl of allTemplates) {
    const filtered = tpl.data.exercises.filter((it) => it.exerciseId !== exerciseId);
    if (filtered.length === tpl.data.exercises.length) continue;
    const cleaned = {
      ...tpl.data,
      exercises: normalizeSupersetGroups(filtered),
      updatedAt: now,
    };
    await repo.put("training_template", workoutTemplateSchema, cleaned, { baseVersion: tpl.version, updatedAt: now });
  }
}

export function prepareMotionSpecForSave(
  spec: ExerciseMotionSpec,
  fallbackId: string,
): { motionSpec: ExerciseMotionSpec; issues: MotionDiagnostic[]; fixes: string[] } {
  const report = validateMotionSpec(spec);
  const normalized = report.normalizedSpec ?? spec;
  return {
    motionSpec: { ...normalized, id: normalized.id ?? fallbackId },
    issues: report.issues,
    fixes: report.fixes,
  };
}

export function normalizeRoutineExercises(
  exercises: readonly WorkoutTemplateExercise[],
): { exercises: WorkoutTemplateExercise[]; motionWarnings: MotionDiagnostic[] } {
  const motionWarnings: MotionDiagnostic[] = [];
  const normalized = exercises.map((item) => {
    if (!item.motionSpec) return item;
    const prepared = prepareMotionSpecForSave(item.motionSpec, `${item.exerciseId}-variant`);
    motionWarnings.push(...prepared.issues);
    return { ...item, motionSpec: prepared.motionSpec };
  });
  return { exercises: normalized, motionWarnings };
}

