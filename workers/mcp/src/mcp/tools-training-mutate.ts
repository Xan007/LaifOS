import {
  calisthenicsExerciseSchema,
  muscleFeelLogSchema,
  normalizeSupersetGroups,
  savedWorkoutTimerSchema,
  trainingSettingsSchema,
  trainingWikiNoteSchema,
  workoutSessionSchema,
  workoutTemplateSchema,
  type TrainingEquipment,
  type TrainingSettings,
  type WarmupStep,
} from "@laifos/core";
import type { McpVaultRepo } from "../vault/mcp-repo.ts";
import type { TrainingMutateArgs, WarmupStepInput } from "./tools-training-schema.ts";

function normalizeWarmupSteps(steps: readonly WarmupStepInput[] | null | undefined): WarmupStep[] | undefined {
  if (!steps || steps.length === 0) return undefined;
  return steps.map((s) => ({
    id: s.id?.trim() || crypto.randomUUID(),
    name: s.name.trim(),
    durationSeconds: Math.max(5, Math.min(600, Math.round(s.durationSeconds))),
    cue: s.cue?.trim() || undefined,
    transitionSeconds: s.transitionSeconds,
  }));
}

async function loadOrDefaultSettings(repo: McpVaultRepo, now: string): Promise<{ version: number; data: TrainingSettings }> {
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

async function cleanupDeletedExerciseRefs(repo: McpVaultRepo, exerciseId: string, now: string): Promise<void> {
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

export async function executeTrainingMutate(repo: McpVaultRepo, args: TrainingMutateArgs): Promise<unknown> {
  const now = new Date().toISOString();
  const action = args.action;

  const warmupTargetIsRoutine = args.target === "warmup" && (args.scope === "routine" || Boolean(args.routineId || args.id));
  const warmupTargetIsGlobal = args.target === "warmup" && !warmupTargetIsRoutine;
  const isClearWarmup = args.operation === "clear" || Boolean(args.delete);

  if (action === "set_global_warmup" || action === "clear_global_warmup" || warmupTargetIsGlobal) {
    const cur = await loadOrDefaultSettings(repo, now);
    const clearing = action === "clear_global_warmup" || (warmupTargetIsGlobal && isClearWarmup);
    const nextSteps = clearing ? undefined : normalizeWarmupSteps(args.steps ?? args.warmupSteps ?? args.globalWarmup);
    if (!clearing && (!nextSteps || nextSteps.length === 0)) {
      throw new Error("WARMUP_STEPS_REQUIRED");
    }
    const updated: TrainingSettings = { ...cur.data, globalWarmup: nextSteps, id: "training-settings", updatedAt: now };
    await repo.put("training_settings", trainingSettingsSchema, updated, { baseVersion: cur.version, updatedAt: now });
    return { updated, globalWarmup: updated.globalWarmup ?? [] };
  }

  if (action === "set_routine_warmup" || action === "clear_routine_warmup" || warmupTargetIsRoutine) {
    const targetId = args.routineId ?? args.id;
    if (!targetId) throw new Error("ROUTINE_ID_REQUIRED");
    const existing = await repo.get("training_template", workoutTemplateSchema, targetId);
    if (!existing) throw new Error("TEMPLATE_NOT_FOUND");
    const clearing = action === "clear_routine_warmup" || (warmupTargetIsRoutine && isClearWarmup);
    const nextSteps = clearing ? undefined : normalizeWarmupSteps(args.steps ?? args.warmupSteps ?? args.customWarmup);
    if (!clearing && (!nextSteps || nextSteps.length === 0) && args.warmupMode !== "auto" && args.warmupMode !== "global") {
      throw new Error("WARMUP_STEPS_REQUIRED");
    }
    const updated = {
      ...existing.data,
      customWarmup: clearing ? undefined : nextSteps,
      warmupMode: clearing ? undefined : (args.warmupMode ?? "custom"),
      updatedAt: now,
    };
    await repo.put("training_template", workoutTemplateSchema, updated, { baseVersion: existing.version, updatedAt: now });
    return { updated };
  }

  if (action === "clear_training_history" || args.target === "history") {
    if (args.confirm !== true) throw new Error("CONFIRM_REQUIRED");
    const sessions = await repo.list("training_session", workoutSessionSchema);
    for (const s of sessions) {
      await repo.put("training_session", workoutSessionSchema, { ...s.data, updatedAt: now, deletedAt: now }, {
        baseVersion: s.version,
        updatedAt: now,
        deletedAt: now,
      });
    }
    return { clearedCount: sessions.length };
  }

  const isExercise = args.target === "exercise" || action === "create_exercise" || action === "update_exercise" || action === "delete_exercise";
  if (isExercise) {
    const id = args.id ?? args.exerciseId;
    const shouldDelete = action === "delete_exercise" || Boolean(args.delete);
    if (id || action === "update_exercise" || shouldDelete) {
      if (!id) throw new Error("EXERCISE_ID_REQUIRED");
      const existing = await repo.get("training_exercise", calisthenicsExerciseSchema, id);
      if (!existing) throw new Error("EXERCISE_NOT_FOUND");
      const deletedAt = shouldDelete ? now : null;
      const singleEq = typeof args.equipment === "string" ? args.equipment : undefined;
      const updated = {
        ...existing.data,
        name: args.name ?? existing.data.name,
        alias: args.alias ?? existing.data.alias,
        pattern: args.pattern ?? existing.data.pattern,
        mode: args.mode ?? existing.data.mode,
        equipment: singleEq ?? existing.data.equipment,
        primaryMuscles: args.primaryMuscles ?? existing.data.primaryMuscles,
        secondaryMuscles: args.secondaryMuscles ?? existing.data.secondaryMuscles,
        cue: args.cue ?? existing.data.cue,
        notes: args.notes ?? existing.data.notes,
        mediaLinks: args.mediaLinks ?? existing.data.mediaLinks,
        easierId: args.easierId === null ? undefined : (args.easierId ?? existing.data.easierId),
        harderId: args.harderId === null ? undefined : (args.harderId ?? existing.data.harderId),
        updatedAt: now,
        deletedAt,
      };
      await repo.put("training_exercise", calisthenicsExerciseSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
      if (shouldDelete) await cleanupDeletedExerciseRefs(repo, id, now);
      return shouldDelete ? { deleted: updated } : { updated };
    }
    if (!args.name) throw new Error("NAME_REQUIRED");
    const singleEq: TrainingEquipment = typeof args.equipment === "string" ? args.equipment : "none";
    const created = {
      id: crypto.randomUUID(), name: args.name, alias: args.alias, pattern: args.pattern ?? "other",
      mode: args.mode ?? "reps", equipment: singleEq, primaryMuscles: args.primaryMuscles ?? [],
      secondaryMuscles: args.secondaryMuscles ?? [], cue: args.cue, notes: args.notes,
      mediaLinks: args.mediaLinks ?? [], easierId: args.easierId ?? undefined, harderId: args.harderId ?? undefined,
      createdAt: now, updatedAt: now, deletedAt: null,
    };
    await repo.put("training_exercise", calisthenicsExerciseSchema, created, { baseVersion: 0, updatedAt: now });
    return { created };
  }

  const isRoutine = args.target === "template" || action === "create_routine" || action === "update_routine" || action === "delete_routine";
  if (isRoutine) {
    const id = args.id ?? args.routineId;
    const shouldDelete = action === "delete_routine" || Boolean(args.delete);
    if (id || action === "update_routine" || shouldDelete) {
      if (!id) throw new Error("ROUTINE_ID_REQUIRED");
      const existing = await repo.get("training_template", workoutTemplateSchema, id);
      if (!existing) throw new Error("TEMPLATE_NOT_FOUND");
      const deletedAt = shouldDelete ? now : null;
      const updated = {
        ...existing.data,
        name: args.name ?? existing.data.name,
        kind: args.kind ?? existing.data.kind,
        executionStyle: args.executionStyle ?? existing.data.executionStyle,
        orderIndex: args.orderIndex ?? existing.data.orderIndex,
        exercises: args.exercises ?? existing.data.exercises,
        notes: args.notes ?? existing.data.notes,
        mediaLinks: args.mediaLinks ?? existing.data.mediaLinks,
        customWarmup: args.customWarmup === null ? undefined : (normalizeWarmupSteps(args.customWarmup ?? args.warmupSteps) ?? existing.data.customWarmup),
        warmupMode: args.warmupMode === null ? undefined : (args.warmupMode ?? existing.data.warmupMode),
        archived: args.archived ?? existing.data.archived,
        updatedAt: now,
        deletedAt,
      };
      await repo.put("training_template", workoutTemplateSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
      return shouldDelete ? { deleted: updated } : { updated };
    }
    if (!args.name) throw new Error("NAME_REQUIRED");
    const all = await repo.list("training_template", workoutTemplateSchema);
    const created = {
      id: crypto.randomUUID(), name: args.name, kind: args.kind ?? "strength",
      executionStyle: args.executionStyle ?? (args.kind === "mobility" ? "circuit" : "sets"),
      orderIndex: args.orderIndex ?? all.length, exercises: args.exercises ?? [],
      notes: args.notes, mediaLinks: args.mediaLinks ?? [],
      customWarmup: normalizeWarmupSteps(args.customWarmup ?? args.warmupSteps), warmupMode: args.warmupMode ?? undefined,
      archived: args.archived ?? false, createdAt: now, updatedAt: now, deletedAt: null,
    };
    await repo.put("training_template", workoutTemplateSchema, created, { baseVersion: 0, updatedAt: now });
    return { created };
  }

  const isSession = args.target === "session" || action === "log_session" || action === "update_session" || action === "delete_session";
  if (isSession) {
    const id = args.id ?? args.sessionId;
    const shouldDelete = action === "delete_session" || Boolean(args.delete);
    if (shouldDelete || action === "update_session") {
      if (!id) throw new Error("SESSION_ID_REQUIRED");
      const existing = await repo.get("training_session", workoutSessionSchema, id);
      if (!existing) throw new Error("SESSION_NOT_FOUND");
      const deletedAt = shouldDelete ? now : null;
      const updated = {
        ...existing.data,
        templateId: args.templateId ?? existing.data.templateId,
        templateName: args.templateName ?? existing.data.templateName,
        kind: args.kind ?? existing.data.kind,
        warmedUp: args.warmedUp ?? existing.data.warmedUp,
        startedAt: args.startedAt ?? existing.data.startedAt,
        finishedAt: args.finishedAt ?? existing.data.finishedAt,
        entries: args.entries ?? existing.data.entries,
        bodyFeelAfter: args.bodyFeelAfter ?? existing.data.bodyFeelAfter,
        note: args.note ?? existing.data.note,
        updatedAt: now,
        deletedAt,
      };
      await repo.put("training_session", workoutSessionSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
      return shouldDelete ? { deleted: updated } : { updated };
    }
    if (!args.templateName) throw new Error("TEMPLATE_NAME_REQUIRED");
    const created = {
      id: id ?? crypto.randomUUID(), templateId: args.templateId, templateName: args.templateName,
      kind: args.kind, warmedUp: args.warmedUp, startedAt: args.startedAt ?? now, finishedAt: args.finishedAt ?? now,
      entries: args.entries ?? [], bodyFeelAfter: args.bodyFeelAfter, note: args.note, updatedAt: now, deletedAt: null,
    };
    await repo.put("training_session", workoutSessionSchema, created, { baseVersion: 0, updatedAt: now });
    return { created };
  }

  if (args.target === "muscle_feel" || action === "log_muscle_feel") {
    if (!args.muscle || !args.status) throw new Error("MUSCLE_AND_STATUS_REQUIRED");
    const created = { id: crypto.randomUUID(), muscle: args.muscle, status: args.status, note: args.note, recordedAt: now, updatedAt: now, deletedAt: null };
    await repo.put("muscle_feel_log", muscleFeelLogSchema, created, { baseVersion: 0, updatedAt: now });
    return { created };
  }

  const isNote = args.target === "wiki_note" || action === "create_note" || action === "update_note" || action === "delete_note";
  if (isNote) {
    const shouldDelete = action === "delete_note" || Boolean(args.delete);
    if (args.id || action === "update_note" || shouldDelete) {
      if (!args.id) throw new Error("WIKI_NOTE_ID_REQUIRED");
      const existing = await repo.get("training_wiki", trainingWikiNoteSchema, args.id);
      if (!existing) throw new Error("WIKI_NOTE_NOT_FOUND");
      const deletedAt = shouldDelete ? now : null;
      const updated = {
        ...existing.data, title: args.title ?? existing.data.title, category: args.category ?? existing.data.category,
        content: args.content ?? existing.data.content, mediaLinks: args.mediaLinks ?? existing.data.mediaLinks,
        pinned: args.pinned ?? existing.data.pinned, updatedAt: now, deletedAt,
      };
      await repo.put("training_wiki", trainingWikiNoteSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
      return shouldDelete ? { deleted: updated } : { updated };
    }
    if (!args.title) throw new Error("TITLE_REQUIRED");
    const created = {
      id: crypto.randomUUID(), title: args.title, category: args.category ?? "personal", content: args.content ?? "",
      mediaLinks: args.mediaLinks ?? [], pinned: args.pinned ?? false, createdAt: now, updatedAt: now, deletedAt: null,
    };
    await repo.put("training_wiki", trainingWikiNoteSchema, created, { baseVersion: 0, updatedAt: now });
    return { created };
  }

  if (args.target === "timer" || action === "save_timer" || action === "delete_timer") {
    const shouldDelete = action === "delete_timer" || Boolean(args.delete);
    if (args.id || shouldDelete) {
      if (!args.id) throw new Error("TIMER_ID_REQUIRED");
      const existing = await repo.get("training_timer", savedWorkoutTimerSchema, args.id);
      if (!existing) throw new Error("TIMER_NOT_FOUND");
      const deletedAt = shouldDelete ? now : null;
      const updated = { ...existing.data, name: args.name ?? existing.data.name, config: args.config ?? existing.data.config, updatedAt: now, deletedAt };
      await repo.put("training_timer", savedWorkoutTimerSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
      return shouldDelete ? { deleted: updated } : { updated };
    }
    if (!args.name || !args.config) throw new Error("NAME_AND_CONFIG_REQUIRED");
    const created = { id: crypto.randomUUID(), name: args.name, config: args.config, createdAt: now, updatedAt: now, deletedAt: null };
    await repo.put("training_timer", savedWorkoutTimerSchema, created, { baseVersion: 0, updatedAt: now });
    return { created };
  }

  const cur = await loadOrDefaultSettings(repo, now);
  const equipmentList = args.availableEquipment ?? (Array.isArray(args.equipment) ? args.equipment : undefined);
  const nextSchedulingMode = args.schedulingMode ?? args.rotationMode;
  const rawGlobal = args.globalWarmup !== undefined ? args.globalWarmup : (args.warmupSteps ?? args.steps);
  const updated: TrainingSettings = {
    ...cur.data,
    ...(equipmentList ? { equipment: equipmentList } : {}),
    ...(args.todayEquipment !== undefined ? { todayEquipment: args.todayEquipment } : {}),
    ...(nextSchedulingMode ? { schedulingMode: nextSchedulingMode } : {}),
    ...(args.nextTemplateId !== undefined ? { nextTemplateId: args.nextTemplateId } : {}),
    ...(args.bodyModel ? { bodyModel: args.bodyModel } : {}),
    ...(args.contextNote !== undefined ? { contextNote: args.contextNote } : {}),
    ...(args.dailyWellbeing !== undefined ? { dailyWellbeing: args.dailyWellbeing } : {}),
    ...(rawGlobal !== undefined ? { globalWarmup: normalizeWarmupSteps(rawGlobal) } : {}),
    id: "training-settings",
    updatedAt: now,
  };
  await repo.put("training_settings", trainingSettingsSchema, updated, { baseVersion: cur.version, updatedAt: now });
  return { updated };
}
