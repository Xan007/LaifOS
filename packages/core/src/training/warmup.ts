import type {
  CalisthenicsExercise,
  MuscleGroup,
  TimerPresetConfig,
  WorkoutTemplate,
} from "../schemas/training.ts";

export type WarmupFocus = "upper" | "lower" | "full";

export interface WarmupStep {
  name: string;
  durationSeconds: number;
  cue: string;
  transitionSeconds: number;
}

export interface WarmupSequence {
  focus: WarmupFocus;
  totalSeconds: number;
  steps: WarmupStep[];
  timerConfig: TimerPresetConfig;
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
    name: "Círculos de muñecas",
    durationSeconds: 35,
    cue: "En cuatro apoyos o de pie, gira suavemente en ambos sentidos sin dolor.",
    transitionSeconds: 5,
  },
  {
    name: "Círculos de hombros y brazos",
    durationSeconds: 35,
    cue: "Movimientos amplios y fluidos hacia adelante y atrás, cuello relajado.",
    transitionSeconds: 5,
  },
  {
    name: "Retracción escapular y gato-vaca",
    durationSeconds: 40,
    cue: "Empuja el suelo y junta escápulas alternando con respiración lenta.",
    transitionSeconds: 5,
  },
  {
    name: "Rotación torácica",
    durationSeconds: 40,
    cue: "Abre el pecho hacia cada lado siguiendo la mano con la mirada.",
    transitionSeconds: 5,
  },
  {
    name: "Activación suave de empuje y core",
    durationSeconds: 30,
    cue: "Plancha alta o flexiones muy ligeras para despertar hombros y abdomen.",
    transitionSeconds: 5,
  },
];

const LOWER_STEPS: readonly WarmupStep[] = [
  {
    name: "Movilidad de tobillos",
    durationSeconds: 35,
    cue: "Lleva la rodilla por delante de los dedos manteniendo el talón apoyado.",
    transitionSeconds: 5,
  },
  {
    name: "Apertura de cadera 90/90",
    durationSeconds: 40,
    cue: "Cambia de lado lento con espalda larga y sin forzar las rodillas.",
    transitionSeconds: 5,
  },
  {
    name: "Sentadilla profunda asistida",
    durationSeconds: 40,
    cue: "Baja cómodo, balancea suave el peso entre pies y abre rodillas.",
    transitionSeconds: 5,
  },
  {
    name: "Puente de glúteo suave",
    durationSeconds: 35,
    cue: "Empuja con los talones, pausa breve arriba sin arquear la lumbar.",
    transitionSeconds: 5,
  },
  {
    name: "Zancada suave con apertura",
    durationSeconds: 35,
    cue: "Paso largo alternando piernas para preparar cadera y cuádriceps.",
    transitionSeconds: 5,
  },
];

const FULL_STEPS: readonly WarmupStep[] = [
  {
    name: "Círculos de muñecas y tobillos",
    durationSeconds: 35,
    cue: "Suelta articulaciones sin apuro cambiando de sentido a mitad.",
    transitionSeconds: 5,
  },
  {
    name: "Hombros y retracción escapular",
    durationSeconds: 35,
    cue: "Círculos amplios seguidos de activar escápulas abajo y atrás.",
    transitionSeconds: 5,
  },
  {
    name: "Rotación torácica y gato-vaca",
    durationSeconds: 40,
    cue: "Moviliza columna alta y media coordinando con respiración tranquila.",
    transitionSeconds: 5,
  },
  {
    name: "Apertura de cadera 90/90",
    durationSeconds: 40,
    cue: "Rota suavemente de lado a lado con pecho abierto.",
    transitionSeconds: 5,
  },
  {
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

/**
 * Generates a contextual 3–4 minute guided warmup sequence ready to run on TimerEngine.
 */
export function buildWarmupSequence(
  template: WorkoutTemplate | null | undefined,
  exercises: readonly CalisthenicsExercise[],
): WarmupSequence {
  const focus = detectWarmupFocus(template, exercises);
  const steps = (focus === "lower" ? LOWER_STEPS : focus === "full" ? FULL_STEPS : UPPER_STEPS).map((s) => ({
    ...s,
  }));
  const transitionSec = steps[0]?.transitionSeconds ?? 5;
  const prepSeconds = 5;
  const workTotal = steps.reduce((sum, s) => sum + s.durationSeconds, 0);
  const totalSeconds = prepSeconds + workTotal + Math.max(0, steps.length - 1) * transitionSec;

  const timerConfig: TimerPresetConfig = {
    mode: "intervals",
    prepSeconds,
    workSeconds: steps[0]?.durationSeconds ?? 35,
    restSeconds: transitionSec,
    rounds: steps.length,
    cycles: 1,
    cycleRestSeconds: 0,
    amrapMinutes: 4,
    roundLabels: steps.map((s) => s.name),
    roundExerciseIds: [],
    roundDurationsSec: steps.map((s) => s.durationSeconds),
    roundCues: steps.map((s) => s.cue),
    restLabel: "Cambio",
  };

  return { focus, totalSeconds, steps, timerConfig };
}
