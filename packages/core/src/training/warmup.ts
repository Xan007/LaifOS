import type {
  CalisthenicsExercise,
  MuscleGroup,
  TimerPresetConfig,
  TrainingSettings,
  WarmupStep,
  WorkoutTemplate,
} from "../schemas/training.ts";
import {
  FULL_STEPS,
  LOWER_STEPS,
  UPPER_CORE_STEPS,
  UPPER_MIXED_STEPS,
  UPPER_PULL_STEPS,
  UPPER_PUSH_STEPS,
} from "./warmup-steps.ts";

export type WarmupFocus = "upper" | "lower" | "full";
export type WarmupSource = "routine" | "global" | "auto";
type UpperWarmupVariant = "push" | "pull" | "core" | "mixed";

export interface WarmupSequence {
  focus: WarmupFocus;
  totalSeconds: number;
  steps: WarmupStep[];
  timerConfig: TimerPresetConfig;
}

export interface ResolvedWarmup extends WarmupSequence {
  source: WarmupSource;
}

const UPPER_PATTERNS = new Set(["push_h", "push_v", "pull_h", "pull_v", "core"]);
const PUSH_PATTERNS = new Set(["push_h", "push_v"]);
const PULL_PATTERNS = new Set(["pull_h", "pull_v"]);
const LOWER_MUSCLES = new Set<MuscleGroup>(["quadriceps", "hamstring", "gluteal", "calves"]);
const UPPER_MUSCLES = new Set<MuscleGroup>([
  "chest",
  "deltoids",
  "triceps",
  "upper-back",
  "trapezius",
  "biceps",
  "forearm",
  "abs",
  "obliques",
]);

function detectUpperVariant(
  template: WorkoutTemplate | null | undefined,
  exercises: readonly CalisthenicsExercise[],
): UpperWarmupVariant {
  if (!template || template.exercises.length === 0) return "mixed";
  const byId = new Map(exercises.map((e) => [e.id, e]));
  let hasPush = false;
  let hasPull = false;
  let hasCore = false;

  for (const item of template.exercises) {
    const ex = byId.get(item.exerciseId);
    if (!ex) continue;
    if (PUSH_PATTERNS.has(ex.pattern)) hasPush = true;
    else if (PULL_PATTERNS.has(ex.pattern)) hasPull = true;
    else if (ex.pattern === "core") hasCore = true;
  }

  if (hasPush && hasPull) return "mixed";
  if (hasPull) return "pull";
  if (hasPush) return "push";
  if (hasCore) return "core";
  return "mixed";
}

function detectWarmupFocus(
  template: WorkoutTemplate | null | undefined,
  exercises: readonly CalisthenicsExercise[],
): WarmupFocus {
  if (!template || template.exercises.length === 0) return "full";
  const byId = new Map(exercises.map((e) => [e.id, e]));
  let hasUpper = false;
  let hasLower = false;

  for (const item of template.exercises) {
    const ex = byId.get(item.exerciseId);
    if (!ex) continue;
    if (ex.pattern === "legs") hasLower = true;
    else if (UPPER_PATTERNS.has(ex.pattern)) hasUpper = true;

    for (const m of ex.primaryMuscles) {
      if (LOWER_MUSCLES.has(m)) hasLower = true;
      if (UPPER_MUSCLES.has(m)) hasUpper = true;
    }
  }

  if (hasUpper && hasLower) return "full";
  if (hasLower) return "lower";
  return "upper";
}

export function buildWarmupTimerConfig(
  rawSteps: readonly WarmupStep[],
  prepSeconds = 5,
): { totalSeconds: number; steps: WarmupStep[]; timerConfig: TimerPresetConfig } {
  const steps = rawSteps.map((s) => ({
    ...s,
    durationSeconds: Math.max(5, Math.min(600, Math.round(s.durationSeconds))),
    transitionSeconds: s.transitionSeconds !== undefined ? Math.max(0, Math.min(60, Math.round(s.transitionSeconds))) : 5,
  }));
  const transitions = steps.slice(0, -1).map((s) => s.transitionSeconds ?? 5);
  const workTotal = steps.reduce((sum, s) => sum + s.durationSeconds, 0);
  const restTotal = transitions.reduce((sum, sec) => sum + sec, 0);
  const effectivePrep = steps.length > 0 ? prepSeconds : 0;
  const totalSeconds = effectivePrep + workTotal + restTotal;
  const defaultTransition = transitions[0] ?? 5;

  const timerConfig: TimerPresetConfig = {
    mode: "intervals",
    prepSeconds: effectivePrep,
    workSeconds: steps[0]?.durationSeconds ?? 35,
    restSeconds: defaultTransition,
    rounds: Math.max(1, steps.length),
    cycles: 1,
    cycleRestSeconds: 0,
    amrapMinutes: Math.max(1, Math.round(totalSeconds / 60)),
    roundLabels: steps.map((s) => s.name),
    roundExerciseIds: [],
    roundDurationsSec: steps.map((s) => s.durationSeconds),
    roundRestSeconds: transitions.length > 0 ? transitions : undefined,
    roundCues: steps.map((s) => s.cue ?? ""),
    restLabel: "Cambio",
  };

  return { totalSeconds, steps, timerConfig };
}

/**
 * Generates a contextual 3–4 minute guided warmup sequence ready to run on TimerEngine.
 */
export function buildWarmupSequence(
  template: WorkoutTemplate | null | undefined,
  exercises: readonly CalisthenicsExercise[],
): WarmupSequence {
  const focus = detectWarmupFocus(template, exercises);
  let rawSteps: readonly WarmupStep[];
  if (focus === "lower") {
    rawSteps = LOWER_STEPS;
  } else if (focus === "full") {
    rawSteps = FULL_STEPS;
  } else {
    const variant = detectUpperVariant(template, exercises);
    rawSteps =
      variant === "pull"
        ? UPPER_PULL_STEPS
        : variant === "push"
          ? UPPER_PUSH_STEPS
          : variant === "core"
            ? UPPER_CORE_STEPS
            : UPPER_MIXED_STEPS;
  }
  const { totalSeconds, steps, timerConfig } = buildWarmupTimerConfig(rawSteps);
  return { focus, totalSeconds, steps, timerConfig };
}

/**
 * Deterministic warmup resolution:
 * 1. Routine customWarmup (when non-empty and warmupMode !== 'global' && warmupMode !== 'auto')
 * 2. Global warmup from settings/state (when non-empty and warmupMode !== 'auto')
 * 3. Automatic contextual warmup generator
 */
export function resolveWarmupForRoutine(
  template: WorkoutTemplate | null | undefined,
  state: Pick<TrainingSettings, "globalWarmup"> | null | undefined,
  exercises: readonly CalisthenicsExercise[],
): ResolvedWarmup {
  const focus = detectWarmupFocus(template, exercises);
  const mode = template?.warmupMode;

  if (template?.customWarmup && template.customWarmup.length > 0 && mode !== "global" && mode !== "auto") {
    const built = buildWarmupTimerConfig(template.customWarmup);
    return { source: "routine", focus, ...built };
  }

  if (state?.globalWarmup && state.globalWarmup.length > 0 && mode !== "auto") {
    const built = buildWarmupTimerConfig(state.globalWarmup);
    return { source: "global", focus, ...built };
  }

  const auto = buildWarmupSequence(template, exercises);
  return { source: "auto", ...auto };
}

export function formatWarmupMinutes(totalSeconds: number): number {
  return Math.max(1, Math.round(totalSeconds / 60));
}
