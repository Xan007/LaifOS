import type {
  CalisthenicsExercise,
  MuscleGroup,
  TimerPresetConfig,
  TrainingSettings,
  WarmupStep,
  WorkoutTemplate,
} from "../schemas/training.ts";

export type WarmupFocus = "upper" | "lower" | "full";
export type WarmupSource = "routine" | "global" | "auto";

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

const UPPER_STEPS: readonly WarmupStep[] = [
  {
    id: "auto-upper-1",
    name: "Círculos de muñecas",
    durationSeconds: 35,
    cue: "En cuatro apoyos o de pie, gira suavemente en ambos sentidos sin dolor.",
    transitionSeconds: 5,
  },
  {
    id: "auto-upper-2",
    name: "Círculos de hombros y brazos",
    durationSeconds: 35,
    cue: "Movimientos amplios y fluidos hacia adelante y atrás, cuello relajado.",
    transitionSeconds: 5,
  },
  {
    id: "auto-upper-3",
    name: "Retracción escapular y gato-vaca",
    durationSeconds: 40,
    cue: "Empuja el suelo y junta escápulas alternando con respiración lenta.",
    transitionSeconds: 5,
  },
  {
    id: "auto-upper-4",
    name: "Rotación torácica",
    durationSeconds: 40,
    cue: "Abre el pecho hacia cada lado siguiendo la mano con la mirada.",
    transitionSeconds: 5,
  },
  {
    id: "auto-upper-5",
    name: "Activación suave de empuje y core",
    durationSeconds: 30,
    cue: "Plancha alta o flexiones muy ligeras para despertar hombros y abdomen.",
    transitionSeconds: 5,
  },
];

const LOWER_STEPS: readonly WarmupStep[] = [
  {
    id: "auto-lower-1",
    name: "Movilidad de tobillos",
    durationSeconds: 35,
    cue: "Lleva la rodilla por delante de los dedos manteniendo el talón apoyado.",
    transitionSeconds: 5,
  },
  {
    id: "auto-lower-2",
    name: "Apertura de cadera 90/90",
    durationSeconds: 40,
    cue: "Cambia de lado lento con espalda larga y sin forzar las rodillas.",
    transitionSeconds: 5,
  },
  {
    id: "auto-lower-3",
    name: "Sentadilla profunda asistida",
    durationSeconds: 40,
    cue: "Baja cómodo, balancea suave el peso entre pies y abre rodillas.",
    transitionSeconds: 5,
  },
  {
    id: "auto-lower-4",
    name: "Puente de glúteo suave",
    durationSeconds: 35,
    cue: "Empuja con los talones, pausa breve arriba sin arquear la lumbar.",
    transitionSeconds: 5,
  },
  {
    id: "auto-lower-5",
    name: "Zancada suave con apertura",
    durationSeconds: 35,
    cue: "Paso largo alternando piernas para preparar cadera y cuádriceps.",
    transitionSeconds: 5,
  },
];

const FULL_STEPS: readonly WarmupStep[] = [
  {
    id: "auto-full-1",
    name: "Círculos de muñecas y tobillos",
    durationSeconds: 35,
    cue: "Suelta articulaciones sin apuro cambiando de sentido a mitad.",
    transitionSeconds: 5,
  },
  {
    id: "auto-full-2",
    name: "Hombros y retracción escapular",
    durationSeconds: 35,
    cue: "Círculos amplios seguidos de activar escápulas abajo y atrás.",
    transitionSeconds: 5,
  },
  {
    id: "auto-full-3",
    name: "Rotación torácica y gato-vaca",
    durationSeconds: 40,
    cue: "Moviliza columna alta y media coordinando con respiración tranquila.",
    transitionSeconds: 5,
  },
  {
    id: "auto-full-4",
    name: "Apertura de cadera 90/90",
    durationSeconds: 40,
    cue: "Rota suavemente de lado a lado con pecho abierto.",
    transitionSeconds: 5,
  },
  {
    id: "auto-full-5",
    name: "Sentadilla profunda y activación",
    durationSeconds: 35,
    cue: "Baja controlado y sube firme para activar piernas y core.",
    transitionSeconds: 5,
  },
];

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
  const rawSteps = focus === "lower" ? LOWER_STEPS : focus === "full" ? FULL_STEPS : UPPER_STEPS;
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
