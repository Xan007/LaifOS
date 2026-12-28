import {
  createOptionalStarterLibrary, MUSCLE_LABELS_ES, TRAINING_EQUIPMENT_LABELS_ES,
  type CalisthenicsExercise,
} from '@laifos/core';

type Movement = Pick<CalisthenicsExercise, 'name' | 'pattern' | 'primaryMuscles' | 'secondaryMuscles' | 'cue'> &
  Partial<Pick<CalisthenicsExercise, 'equipment' | 'mode' | 'alias'>>;

const movements: Record<string, Movement> = {
  'wall-pushup': {
    name: 'Flexiones en pared', alias: 'Wall push-up', pattern: 'push_h', equipment: 'wall_bench',
    primaryMuscles: ['chest', 'triceps'], secondaryMuscles: ['deltoids', 'abs'],
    cue: 'Manos en la pared a la altura del pecho. Acerca el cuerpo en bloque y empuja.',
  },
  'knee-pushup': {
    name: 'Flexiones de rodillas', pattern: 'push_h',
    primaryMuscles: ['chest', 'triceps'], secondaryMuscles: ['deltoids', 'abs'],
    cue: 'Apoya las rodillas y mantén hombros y cadera alineados mientras bajas.',
  },
  'chair-squat': {
    name: 'Sentarse y levantarse', alias: 'Sentadilla en silla', pattern: 'legs', equipment: 'wall_bench',
    primaryMuscles: ['quadriceps', 'gluteal'], secondaryMuscles: ['hamstring'],
    cue: 'Usa una silla estable sin ruedas. Inclínate un poco hacia delante y levántate sin impulso.',
  },
  'reverse-lunge': {
    name: 'Zancada hacia atrás', alias: 'Reverse lunge', pattern: 'legs',
    primaryMuscles: ['quadriceps', 'gluteal'], secondaryMuscles: ['hamstring', 'calves'],
    cue: 'Da un paso atrás. Baja con control y vuelve empujando con el pie de delante.',
  },
  'calf-raise': {
    name: 'Elevación de talones', alias: 'Calf raise', pattern: 'legs', equipment: 'wall_bench',
    primaryMuscles: ['calves'], secondaryMuscles: [],
    cue: 'Apóyate en una superficie firme. Sube los talones y baja despacio.',
  },
  'bird-dog': {
    name: 'Extensión cruzada', alias: 'Bird dog', pattern: 'core',
    primaryMuscles: ['lower-back', 'gluteal'], secondaryMuscles: ['abs', 'obliques'],
    cue: 'A cuatro apoyos, extiende un brazo y la pierna contraria sin girar la pelvis. Alterna.',
  },
  'side-plank': {
    name: 'Plancha lateral', alias: 'Side plank', mode: 'hold', pattern: 'core',
    primaryMuscles: ['obliques'], secondaryMuscles: ['abs', 'gluteal', 'deltoids'],
    cue: 'Codo debajo del hombro. Eleva la cadera y respira. Cambia de lado en la siguiente serie.',
  },
  'band-row': {
    name: 'Remo con banda', pattern: 'pull_h', equipment: 'bands',
    primaryMuscles: ['upper-back', 'biceps'], secondaryMuscles: ['forearm', 'deltoids'],
    cue: 'Con la banda bien anclada, lleva los codos hacia atrás y vuelve con control.',
  },
};

export function normalizeExerciseText(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
}

export function matchesExercise(ex: CalisthenicsExercise, query: string) {
  const words = normalizeExerciseText(query).split(/\s+/);
  const haystack = normalizeExerciseText([
    ex.name, ex.alias, TRAINING_EQUIPMENT_LABELS_ES[ex.equipment], ex.equipment === 'none' ? 'sin equipo' : '',
    ...[...ex.primaryMuscles, ...ex.secondaryMuscles].map((key) => MUSCLE_LABELS_ES[key]),
  ].join(' '));
  return words.every((word) => haystack.includes(word));
}

export function discoveryLibrary(saved: readonly CalisthenicsExercise[], now = new Date().toISOString()) {
  const extras = Object.entries(movements).map(([slug, movement]): CalisthenicsExercise => ({
    id: 'ex-' + slug, equipment: 'none', mode: 'reps', mediaLinks: [],
    createdAt: now, updatedAt: now, deletedAt: null, ...movement,
  }));
  const names = new Set(saved.map((ex) => normalizeExerciseText(ex.name)));
  const ids = new Set(saved.map((ex) => ex.id));
  return [...createOptionalStarterLibrary(now).exercises, ...extras].filter(
    (ex) => !ids.has(ex.id) && !names.has(normalizeExerciseText(ex.name)),
  );
}

export function forLibrary(ex: CalisthenicsExercise, saved: readonly CalisthenicsExercise[]) {
  const ids = new Set(saved.map((item) => item.id));
  return {
    ...ex, easierId: ex.easierId && ids.has(ex.easierId) ? ex.easierId : undefined,
    harderId: ex.harderId && ids.has(ex.harderId) ? ex.harderId : undefined,
  };
}
