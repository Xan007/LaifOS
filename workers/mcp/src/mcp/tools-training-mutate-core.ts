import {
  calisthenicsExerciseSchema,
  resolveExerciseMotionStatus,
  syncRoutineRounds,
  workoutTemplateSchema,
  type TrainingEquipment,
} from "@laifos/core";
import type { McpVaultRepo } from "../vault/mcp-repo.ts";
import {
  cleanupDeletedExerciseRefs,
  normalizeRoutineExercises,
  normalizeWarmupSteps,
  prepareMotionSpecForSave,
} from "./tools-training-helpers.ts";
import type { TrainingMutateArgs } from "./tools-training-schema.ts";

export async function executeExerciseMutate(repo: McpVaultRepo, args: TrainingMutateArgs, now: string): Promise<unknown> {
  const id = args.id ?? args.exerciseId;
  const shouldDelete = args.action === "delete_exercise" || Boolean(args.delete);
  if (id || args.action === "update_exercise" || shouldDelete) {
    if (!id) throw new Error("EXERCISE_ID_REQUIRED");
    const existing = await repo.get("training_exercise", calisthenicsExerciseSchema, id);
    if (!existing) throw new Error("EXERCISE_NOT_FOUND");
    const deletedAt = shouldDelete ? now : null;
    const singleEq = typeof args.equipment === "string" ? args.equipment : undefined;
    const preparedMotion =
      args.clearMotionSpec === true || args.motionSpec === null
        ? undefined
        : args.motionSpec !== undefined
          ? prepareMotionSpecForSave(args.motionSpec, existing.data.id)
          : undefined;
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
      motionSpec:
        args.clearMotionSpec === true || args.motionSpec === null
          ? undefined
          : preparedMotion
            ? preparedMotion.motionSpec
            : existing.data.motionSpec,
      updatedAt: now,
      deletedAt,
    };
    await repo.put("training_exercise", calisthenicsExerciseSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
    if (shouldDelete) await cleanupDeletedExerciseRefs(repo, id, now);
    return shouldDelete
      ? { deleted: updated }
      : {
          updated,
          ...resolveExerciseMotionStatus(updated),
          ...(preparedMotion && (preparedMotion.issues.length || preparedMotion.fixes.length)
            ? { motionDiagnostics: { issues: preparedMotion.issues, fixes: preparedMotion.fixes } }
            : {}),
        };
  }
  if (!args.name) throw new Error("NAME_REQUIRED");
  const singleEq: TrainingEquipment = typeof args.equipment === "string" ? args.equipment : "none";
  const createdId = crypto.randomUUID();
  const preparedMotion = args.motionSpec ? prepareMotionSpecForSave(args.motionSpec, createdId) : undefined;
  const created = {
    id: createdId, name: args.name, alias: args.alias, pattern: args.pattern ?? "other",
    mode: args.mode ?? "reps", equipment: singleEq, primaryMuscles: args.primaryMuscles ?? [],
    secondaryMuscles: args.secondaryMuscles ?? [], cue: args.cue, notes: args.notes,
    mediaLinks: args.mediaLinks ?? [], easierId: args.easierId ?? undefined, harderId: args.harderId ?? undefined,
    ...(preparedMotion ? { motionSpec: preparedMotion.motionSpec } : {}),
    createdAt: now, updatedAt: now, deletedAt: null,
  };
  await repo.put("training_exercise", calisthenicsExerciseSchema, created, { baseVersion: 0, updatedAt: now });
  return {
    created,
    ...resolveExerciseMotionStatus(created),
    ...(preparedMotion && (preparedMotion.issues.length || preparedMotion.fixes.length)
      ? { motionDiagnostics: { issues: preparedMotion.issues, fixes: preparedMotion.fixes } }
      : {}),
  };
}

export async function executeRoutineMutate(repo: McpVaultRepo, args: TrainingMutateArgs, now: string): Promise<unknown> {
  const id = args.id ?? args.routineId;
  const shouldDelete = args.action === "delete_routine" || Boolean(args.delete);
  if (id || args.action === "update_routine" || shouldDelete) {
    if (!id) throw new Error("ROUTINE_ID_REQUIRED");
    const existing = await repo.get("training_template", workoutTemplateSchema, id);
    if (!existing) throw new Error("TEMPLATE_NOT_FOUND");
    const deletedAt = shouldDelete ? now : null;
    const norm = args.exercises ? normalizeRoutineExercises(args.exercises) : undefined;
    const baseExercises = norm ? norm.exercises : existing.data.exercises;
    const nextExercises = args.rounds !== undefined ? syncRoutineRounds(baseExercises, args.rounds) : baseExercises;
    const nextFamilyId =
      args.familyId === null
        ? undefined
        : args.familyId !== undefined
          ? (args.familyId.trim() || undefined)
          : existing.data.familyId;
    const updated = {
      ...existing.data,
      name: args.name ?? existing.data.name,
      kind: args.kind ?? existing.data.kind,
      executionStyle: args.executionStyle ?? existing.data.executionStyle,
      familyId: nextFamilyId,
      orderIndex: args.orderIndex ?? existing.data.orderIndex,
      exercises: nextExercises,
      notes: args.notes ?? existing.data.notes,
      mediaLinks: args.mediaLinks ?? existing.data.mediaLinks,
      customWarmup: args.customWarmup === null ? undefined : (normalizeWarmupSteps(args.customWarmup ?? args.warmupSteps) ?? existing.data.customWarmup),
      warmupMode: args.warmupMode === null ? undefined : (args.warmupMode ?? existing.data.warmupMode),
      archived: args.archived ?? existing.data.archived,
      updatedAt: now,
      deletedAt,
    };
    await repo.put("training_template", workoutTemplateSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
    return shouldDelete
      ? { deleted: updated }
      : { updated, ...(norm?.motionWarnings.length ? { motionWarnings: norm.motionWarnings } : {}) };
  }
  if (!args.name) throw new Error("NAME_REQUIRED");
  const all = await repo.list("training_template", workoutTemplateSchema);
  const rootId = crypto.randomUUID();
  const explicitFamilyId = args.familyId?.trim() || undefined;
  const hasVariants = Boolean(args.variants && args.variants.length > 0);
  const sharedFamilyId = hasVariants ? (explicitFamilyId ?? rootId) : explicitFamilyId;
  const baseOrder = args.orderIndex ?? all.length;
  const rootKind = args.kind ?? "strength";
  const rootExecutionStyle = args.executionStyle ?? (args.kind === "mobility" ? "circuit" : "sets");
  const norm = normalizeRoutineExercises(args.exercises ?? []);
  const initialExercises = args.rounds !== undefined ? syncRoutineRounds(norm.exercises, args.rounds) : norm.exercises;
  const created = {
    id: rootId, name: args.name, kind: rootKind,
    executionStyle: rootExecutionStyle,
    familyId: sharedFamilyId, orderIndex: baseOrder, exercises: initialExercises,
    notes: args.notes, mediaLinks: args.mediaLinks ?? [],
    customWarmup: normalizeWarmupSteps(args.customWarmup ?? args.warmupSteps), warmupMode: args.warmupMode ?? undefined,
    archived: args.archived ?? false, createdAt: now, updatedAt: now, deletedAt: null,
  };
  await repo.put("training_template", workoutTemplateSchema, created, { baseVersion: 0, updatedAt: now });
  if (!hasVariants) {
    return { created, ...(norm.motionWarnings.length ? { motionWarnings: norm.motionWarnings } : {}) };
  }
  const allWarnings = [...norm.motionWarnings];
  const createdVariants = [];
  for (let i = 0; i < args.variants!.length; i += 1) {
    const variant = args.variants![i]!;
    const variantNorm = normalizeRoutineExercises(variant.exercises);
    allWarnings.push(...variantNorm.motionWarnings);
    const variantExercises = args.rounds !== undefined ? syncRoutineRounds(variantNorm.exercises, args.rounds) : variantNorm.exercises;
    const sibling = {
      id: crypto.randomUUID(),
      name: variant.name?.trim() || `${args.name} (${variant.label.trim()})`,
      kind: rootKind,
      executionStyle: variant.executionStyle ?? rootExecutionStyle,
      familyId: sharedFamilyId,
      orderIndex: baseOrder + 1 + i,
      exercises: variantExercises,
      notes: variant.notes,
      mediaLinks: [],
      archived: false,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };
    await repo.put("training_template", workoutTemplateSchema, sibling, { baseVersion: 0, updatedAt: now });
    createdVariants.push(sibling);
  }
  return {
    created,
    variants: createdVariants,
    familyId: sharedFamilyId,
    ...(allWarnings.length ? { motionWarnings: allWarnings } : {}),
  };
}
