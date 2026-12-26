import {
  calisthenicsExerciseSchema,
  normalizeSupersetGroups,
  trainingSettingsSchema,
  workoutTemplateSchema,
  type TrainingSettings,
  type WarmupStep,
} from "@laifos/core";
import type { McpVaultRepo } from "../vault/mcp-repo.ts";
import type { WarmupStepInput } from "./tools-training-schema.ts";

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
