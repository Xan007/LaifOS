import {
  calisthenicsExerciseSchema,
  muscleFeelLogSchema,
  savedWorkoutTimerSchema,
  trainingSettingsSchema,
  trainingWikiNoteSchema,
  workoutSessionSchema,
  workoutTemplateSchema,
  type TrainingSettings,
} from "@laifos/core";
import type { McpVaultRepo } from "../vault/mcp-repo.ts";
import type { TrainingMutateArgs } from "./tools-training.ts";

export async function executeTrainingMutate(repo: McpVaultRepo, args: TrainingMutateArgs): Promise<unknown> {
  const now = new Date().toISOString();

  if (args.target === "exercise") {
    if (args.id) {
      const existing = await repo.get("training_exercise", calisthenicsExerciseSchema, args.id);
      if (!existing) throw new Error("EXERCISE_NOT_FOUND");
      const deletedAt = args.delete ? now : null;
      const updated = {
        ...existing.data,
        name: args.name ?? existing.data.name,
        alias: args.alias ?? existing.data.alias,
        pattern: args.pattern ?? existing.data.pattern,
        mode: args.mode ?? existing.data.mode,
        equipment: args.equipment ?? existing.data.equipment,
        primaryMuscles: args.primaryMuscles ?? existing.data.primaryMuscles,
        secondaryMuscles: args.secondaryMuscles ?? existing.data.secondaryMuscles,
        cue: args.cue ?? existing.data.cue,
        notes: args.notes ?? existing.data.notes,
        mediaLinks: args.mediaLinks ?? existing.data.mediaLinks,
        easierId: args.easierId ?? existing.data.easierId,
        harderId: args.harderId ?? existing.data.harderId,
        updatedAt: now,
        deletedAt,
      };
      await repo.put("training_exercise", calisthenicsExerciseSchema, updated, {
        baseVersion: existing.version,
        updatedAt: now,
        deletedAt,
      });
      return { updated };
    }
    if (!args.name) throw new Error("NAME_REQUIRED");
    const created = {
      id: crypto.randomUUID(),
      name: args.name,
      alias: args.alias,
      pattern: args.pattern ?? "other",
      mode: args.mode ?? "reps",
      equipment: args.equipment ?? "none",
      primaryMuscles: args.primaryMuscles ?? [],
      secondaryMuscles: args.secondaryMuscles ?? [],
      cue: args.cue,
      notes: args.notes,
      mediaLinks: args.mediaLinks ?? [],
      easierId: args.easierId,
      harderId: args.harderId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await repo.put("training_exercise", calisthenicsExerciseSchema, created, { baseVersion: 0, updatedAt: now });
    return { created };
  }

  if (args.target === "template") {
    if (args.id) {
      const existing = await repo.get("training_template", workoutTemplateSchema, args.id);
      if (!existing) throw new Error("TEMPLATE_NOT_FOUND");
      const deletedAt = args.delete ? now : null;
      const updated = {
        ...existing.data,
        name: args.name ?? existing.data.name,
        kind: args.kind ?? existing.data.kind,
        executionStyle: args.executionStyle ?? existing.data.executionStyle,
        orderIndex: args.orderIndex ?? existing.data.orderIndex,
        exercises: args.exercises ?? existing.data.exercises,
        notes: args.notes ?? existing.data.notes,
        mediaLinks: args.mediaLinks ?? existing.data.mediaLinks,
        archived: args.archived ?? existing.data.archived,
        updatedAt: now,
        deletedAt,
      };
      await repo.put("training_template", workoutTemplateSchema, updated, {
        baseVersion: existing.version,
        updatedAt: now,
        deletedAt,
      });
      return { updated };
    }
    if (!args.name) throw new Error("NAME_REQUIRED");
    const all = await repo.list("training_template", workoutTemplateSchema);
    const created = {
      id: crypto.randomUUID(),
      name: args.name,
      kind: args.kind ?? "strength",
      executionStyle: args.executionStyle ?? (args.kind === "mobility" ? "circuit" : "sets"),
      orderIndex: args.orderIndex ?? all.length,
      exercises: args.exercises ?? [],
      notes: args.notes,
      mediaLinks: args.mediaLinks ?? [],
      archived: args.archived ?? false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await repo.put("training_template", workoutTemplateSchema, created, { baseVersion: 0, updatedAt: now });
    return { created };
  }

  if (args.target === "muscle_feel") {
    const created = {
      id: crypto.randomUUID(),
      muscle: args.muscle,
      status: args.status,
      note: args.note,
      recordedAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await repo.put("muscle_feel_log", muscleFeelLogSchema, created, { baseVersion: 0, updatedAt: now });
    return { created };
  }

  if (args.target === "wiki_note") {
    if (args.id) {
      const existing = await repo.get("training_wiki", trainingWikiNoteSchema, args.id);
      if (!existing) throw new Error("WIKI_NOTE_NOT_FOUND");
      const deletedAt = args.delete ? now : null;
      const updated = {
        ...existing.data,
        title: args.title ?? existing.data.title,
        category: args.category ?? existing.data.category,
        content: args.content ?? existing.data.content,
        mediaLinks: args.mediaLinks ?? existing.data.mediaLinks,
        pinned: args.pinned ?? existing.data.pinned,
        updatedAt: now,
        deletedAt,
      };
      await repo.put("training_wiki", trainingWikiNoteSchema, updated, {
        baseVersion: existing.version,
        updatedAt: now,
        deletedAt,
      });
      return { updated };
    }
    if (!args.title) throw new Error("TITLE_REQUIRED");
    const created = {
      id: crypto.randomUUID(),
      title: args.title,
      category: args.category ?? "personal",
      content: args.content ?? "",
      mediaLinks: args.mediaLinks ?? [],
      pinned: args.pinned ?? false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await repo.put("training_wiki", trainingWikiNoteSchema, created, { baseVersion: 0, updatedAt: now });
    return { created };
  }

  if (args.target === "session") {
    const created = {
      id: args.id ?? crypto.randomUUID(),
      templateId: args.templateId,
      templateName: args.templateName,
      kind: args.kind,
      warmedUp: args.warmedUp,
      startedAt: args.startedAt ?? now,
      finishedAt: args.finishedAt ?? now,
      entries: args.entries,
      bodyFeelAfter: args.bodyFeelAfter,
      note: args.note,
      updatedAt: now,
      deletedAt: null,
    };
    await repo.put("training_session", workoutSessionSchema, created, { baseVersion: 0, updatedAt: now });
    return { created };
  }

  if (args.target === "timer") {
    if (args.id) {
      const existing = await repo.get("training_timer", savedWorkoutTimerSchema, args.id);
      if (!existing) throw new Error("TIMER_NOT_FOUND");
      const deletedAt = args.delete ? now : null;
      const updated = {
        ...existing.data,
        name: args.name ?? existing.data.name,
        config: args.config ?? existing.data.config,
        updatedAt: now,
        deletedAt,
      };
      await repo.put("training_timer", savedWorkoutTimerSchema, updated, {
        baseVersion: existing.version,
        updatedAt: now,
        deletedAt,
      });
      return { updated };
    }
    if (!args.name || !args.config) throw new Error("NAME_AND_CONFIG_REQUIRED");
    const created = {
      id: crypto.randomUUID(),
      name: args.name,
      config: args.config,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await repo.put("training_timer", savedWorkoutTimerSchema, created, { baseVersion: 0, updatedAt: now });
    return { created };
  }

  const existing = await repo.get("training_settings", trainingSettingsSchema, "training-settings");
  const updated: TrainingSettings = {
    ...(existing?.data ?? {
      id: "training-settings" as const,
      equipment: ["none"],
      schedulingMode: "rotation" as const,
      bodyModel: "male" as const,
      updatedAt: now,
    }),
    ...(args.equipment ? { equipment: args.equipment } : {}),
    ...(args.schedulingMode ? { schedulingMode: args.schedulingMode } : {}),
    ...(args.nextTemplateId !== undefined ? { nextTemplateId: args.nextTemplateId } : {}),
    ...(args.bodyModel ? { bodyModel: args.bodyModel } : {}),
    ...(args.contextNote !== undefined ? { contextNote: args.contextNote } : {}),
    id: "training-settings",
    updatedAt: now,
  };
  await repo.put("training_settings", trainingSettingsSchema, updated, {
    baseVersion: existing ? existing.version : 0,
    updatedAt: now,
  });
  return { updated };
}
