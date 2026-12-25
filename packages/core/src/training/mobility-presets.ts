import type {
  CalisthenicsExercise,
  TimerPresetConfig,
  WorkoutTemplate,
} from "../schemas/training.ts";

export type MobilityPresetId = "mob-full-8" | "mob-upper-6" | "mob-lower-6";

export interface MobilityPresetStep {
  exerciseId: string;
  name: string;
  durationSeconds: number;
  cue: string;
}

export interface MobilityPresetSpec {
  id: MobilityPresetId;
  name: string;
  approxMinutes: number;
  summaryEs: string;
  steps: readonly MobilityPresetStep[];
}

export const MOBILITY_PRESETS: readonly MobilityPresetSpec[] = [
  {
    id: "mob-full-8",
    name: "Movilidad completa suave",
    approxMinutes: 8,
    summaryEs: "Cuello, columna, hombros, cadera y tobillos sin prisa.",
    steps: [
      {
        exerciseId: "ex-mob-cat-cow",
        name: "Gato-vaca lento",
        durationSeconds: 60,
        cue: "Inhala abriendo el pecho, exhala redondeando vértebra a vértebra.",
      },
      {
        exerciseId: "ex-mob-thoracic",
        name: "Rotación torácica en el suelo",
        durationSeconds: 60,
        cue: "30 s por lado, sigue la mano con la mirada y suelta la tensión.",
      },
      {
        exerciseId: "ex-mob-shoulder-opener",
        name: "Apertura de hombros y pecho",
        durationSeconds: 60,
        cue: "Brazos apoyados adelante o en pared, deja caer el pecho suave.",
      },
      {
        exerciseId: "ex-mob-hip-9090",
        name: "Cadera 90/90 alterna",
        durationSeconds: 60,
        cue: "Pasa lento de un lado al otro manteniendo la columna larga.",
      },
      {
        exerciseId: "ex-mob-deep-squat",
        name: "Sentadilla profunda de descanso",
        durationSeconds: 60,
        cue: "Talones apoyados si puedes, respira hacia el abdomen y abre rodillas.",
      },
      {
        exerciseId: "ex-mob-hamstring-fold",
        name: "Estiramiento suave de isquios",
        durationSeconds: 60,
        cue: "Rodillas ligeramente flexionadas, inclina desde la cadera sin tirar.",
      },
      {
        exerciseId: "ex-mob-ankle-rock",
        name: "Balanceo de tobillos",
        durationSeconds: 60,
        cue: "30 s por lado, rodilla adelante sin despegar el talón.",
      },
    ],
  },
  {
    id: "mob-upper-6",
    name: "Muñecas, hombros y espalda",
    approxMinutes: 6,
    summaryEs: "Ideal después de sesiones de empuje, tirón o mucho computador.",
    steps: [
      {
        exerciseId: "ex-mob-wrist-prep",
        name: "Descarga y extensión de muñecas",
        durationSeconds: 50,
        cue: "Palmas apoyadas con suavidad, balancea el peso lento adelante y atrás.",
      },
      {
        exerciseId: "ex-mob-cat-cow",
        name: "Gato-vaca lento",
        durationSeconds: 55,
        cue: "Mueve toda la espalda con respiración profunda y hombros lejos de orejas.",
      },
      {
        exerciseId: "ex-mob-thread-needle",
        name: "Enhebrar la aguja",
        durationSeconds: 60,
        cue: "30 s por lado, apoya el hombro en el suelo y respira hacia la espalda alta.",
      },
      {
        exerciseId: "ex-mob-shoulder-opener",
        name: "Apertura de hombros y pecho",
        durationSeconds: 60,
        cue: "Posición del cachorro o apoyo en banco, relaja cuello y mandíbula.",
      },
      {
        exerciseId: "ex-mob-thoracic",
        name: "Rotación torácica en el suelo",
        durationSeconds: 60,
        cue: "30 s por lado buscando abrir costillas sin levantar las rodillas.",
      },
      {
        exerciseId: "ex-mob-child-pose",
        name: "Postura del niño lateral",
        durationSeconds: 50,
        cue: "Camina las manos un poco a cada lado para estirar dorsales.",
      },
    ],
  },
  {
    id: "mob-lower-6",
    name: "Cadera, isquios y tobillos",
    approxMinutes: 6,
    summaryEs: "Suelta piernas y zona baja tras entrenar o pasar horas sentado.",
    steps: [
      {
        exerciseId: "ex-mob-ankle-rock",
        name: "Balanceo de tobillos",
        durationSeconds: 55,
        cue: "Empuja suavemente la rodilla hacia adelante manteniendo el talón firme.",
      },
      {
        exerciseId: "ex-mob-hip-9090",
        name: "Cadera 90/90 alterna",
        durationSeconds: 60,
        cue: "Rota lento, sin forzar, apoyando manos atrás si hace falta.",
      },
      {
        exerciseId: "ex-mob-couch-lunge",
        name: "Estocada baja para flexores",
        durationSeconds: 60,
        cue: "30 s por pierna, activa glúteo trasero y mantén torso erguido.",
      },
      {
        exerciseId: "ex-mob-hamstring-fold",
        name: "Estiramiento suave de isquios",
        durationSeconds: 60,
        cue: "30 s por pierna o bilateral suave, espalda larga al inclinarte.",
      },
      {
        exerciseId: "ex-mob-pigeon-gentle",
        name: "Paloma suave o figura 4",
        durationSeconds: 60,
        cue: "30 s por lado para soltar glúteo profundo sin molestia en rodilla.",
      },
      {
        exerciseId: "ex-mob-deep-squat",
        name: "Sentadilla profunda de descanso",
        durationSeconds: 45,
        cue: "Respira profundo abajo, dejando caer la cadera con calma.",
      },
    ],
  },
];

export function createMobilityPresetData(
  presetId: MobilityPresetId,
  nowIso: string = new Date().toISOString(),
  orderIndex = 0,
): { exercises: CalisthenicsExercise[]; template: WorkoutTemplate } {
  const spec = MOBILITY_PRESETS.find((p) => p.id === presetId) ?? MOBILITY_PRESETS[0]!;
  const exercises: CalisthenicsExercise[] = spec.steps.map((step) => ({
    id: step.exerciseId,
    name: step.name,
    pattern: "mobility",
    mode: "hold",
    equipment: "none",
    primaryMuscles: [],
    secondaryMuscles: [],
    cue: step.cue,
    mediaLinks: [],
    createdAt: nowIso,
    updatedAt: nowIso,
    deletedAt: null,
  }));

  const template: WorkoutTemplate = {
    id: `tpl-${spec.id}`,
    name: spec.name,
    kind: "mobility",
    orderIndex,
    executionStyle: "circuit",
    notes: spec.summaryEs,
    mediaLinks: [],
    archived: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    deletedAt: null,
    exercises: spec.steps.map((step) => ({
      exerciseId: step.exerciseId,
      targetSets: 1,
      targetRepsOrSec: step.durationSeconds,
      restSeconds: 5,
    })),
  };

  return { exercises, template };
}

export function buildMobilityPresetFromTemplate(
  template: WorkoutTemplate,
  exercises: readonly CalisthenicsExercise[],
): TimerPresetConfig {
  const byId = new Map(exercises.map((e) => [e.id, e]));
  const items = template.exercises;
  const roundLabels = items.map((item) => byId.get(item.exerciseId)?.name ?? "Postura");
  const roundExerciseIds = items.map((item) => item.exerciseId);
  const roundDurationsSec = items.map((item) => Math.max(10, Math.min(300, item.targetRepsOrSec || 45)));
  const roundCues = items.map((item) => item.note || byId.get(item.exerciseId)?.cue || "");
  const transitionSec = items[0]?.restSeconds ?? 5;

  return {
    mode: "intervals",
    prepSeconds: 5,
    workSeconds: roundDurationsSec[0] ?? 45,
    restSeconds: Math.max(0, Math.min(30, transitionSec)),
    rounds: Math.max(1, items.length),
    cycles: 1,
    cycleRestSeconds: 0,
    amrapMinutes: 8,
    roundLabels,
    roundExerciseIds,
    roundDurationsSec,
    roundCues,
    restLabel: "Cambio de postura",
  };
}

export function estimateMobilityDurationMinutes(template: WorkoutTemplate): number {
  const totalSec = template.exercises.reduce(
    (sum, item, idx) =>
      sum + Math.max(10, item.targetRepsOrSec || 45) + (idx > 0 ? Math.min(30, item.restSeconds ?? 5) : 0),
    5,
  );
  return Math.max(1, Math.round(totalSec / 60));
}
