import {
  buildLocalSessionTimestamp,
  calisthenicsExerciseSchema,
  defaultMusclesForPattern,
  normalizeSupersetGroups,
  trainingSettingsSchema,
  updateSessionDate,
  validateMotionSpec,
  validLeafDate,
  workoutSessionSchema,
  workoutTemplateSchema,
  type ExerciseMotionSpec,
  type MotionDiagnostic,
  type TrainingSettings,
  type WarmupStep,
  type WorkoutEntryLog,
  type WorkoutSession,
  type WorkoutTemplateExercise,
} from "@laifos/core";
import type { McpVaultRepo } from "../vault/mcp-repo.ts";
import type { SessionEntryInput, TrainingMutateArgs, WarmupStepInput } from "./tools-training-schema.ts";
import { syncSessionToLinkedHabits } from "./tools-training-sync.ts";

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

export async function mutateSession(repo: McpVaultRepo, args: TrainingMutateArgs, nowDate: Date): Promise<unknown> {
  const now = nowDate.toISOString();
  const id = args.id ?? args.sessionId;
  const shouldDelete = args.action === "delete_session" || Boolean(args.delete);

  if (args.date && !validLeafDate(args.date, args.date)) {
    throw new Error("INVALID_DATE");
  }

  if (shouldDelete || args.action === "update_session") {
    if (!id) throw new Error("SESSION_ID_REQUIRED");
    const existing = await repo.get("training_session", workoutSessionSchema, id);
    if (!existing) throw new Error("SESSION_NOT_FOUND");
    const deletedAt = shouldDelete ? now : null;
    let updated: WorkoutSession = {
      ...existing.data,
      templateId: args.templateId ?? existing.data.templateId,
      templateName: args.templateName ?? existing.data.templateName,
      kind: args.kind ?? existing.data.kind,
      warmedUp: args.warmedUp ?? existing.data.warmedUp,
      entries: args.entries ? normalizeSessionEntries(args.entries) : existing.data.entries,
      bodyFeelAfter: args.bodyFeelAfter ?? existing.data.bodyFeelAfter,
      note: args.note ?? existing.data.note,
      updatedAt: now,
      deletedAt,
    };
    if (args.date) updated = { ...updateSessionDate(updated, args.date, nowDate), deletedAt };
    if (args.startedAt) updated = { ...updated, startedAt: args.startedAt };
    if (args.finishedAt) updated = { ...updated, finishedAt: args.finishedAt };
    await repo.put("training_session", workoutSessionSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
    if (!shouldDelete && args.syncLinkedHabit === true) {
      const linkedHabitUpdates = await syncSessionToLinkedHabits(repo, updated, { gentle: args.gentle, now: nowDate });
      return { updated, linkedHabitUpdates };
    }
    return shouldDelete ? { deleted: updated } : { updated };
  }

  const entries = normalizeSessionEntries(args.entries ?? []);
  const linkedTemplate = args.templateId ? await repo.get("training_template", workoutTemplateSchema, args.templateId) : null;
  const templateName = args.templateName?.trim() || linkedTemplate?.data.name || "Sesión libre";
  const kind =
    args.kind ??
    (entries.length > 0 && entries.every((entry) => entry.pattern === "mobility") ? "mobility" : "strength");
  const dateTs = args.date ? buildLocalSessionTimestamp(args.date, nowDate) : undefined;
  const created: WorkoutSession = {
    id: id ?? crypto.randomUUID(),
    templateId: args.templateId || undefined,
    templateName,
    kind,
    warmedUp: args.warmedUp,
    startedAt: args.startedAt ?? dateTs ?? now,
    finishedAt: args.finishedAt ?? dateTs ?? now,
    entries,
    bodyFeelAfter: args.bodyFeelAfter,
    note: args.note,
    updatedAt: now,
    deletedAt: null,
  };
  await repo.put("training_session", workoutSessionSchema, created, { baseVersion: 0, updatedAt: now });
  const linkedHabitUpdates =
    args.syncLinkedHabit === false
      ? []
      : await syncSessionToLinkedHabits(repo, created, { gentle: args.gentle, now: nowDate });
  return { created, linkedHabitUpdates };
}
