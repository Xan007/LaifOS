import type { CalisthenicsExercise } from '@laifos/core';

export type SkillLevel = 'inicio' | 'base' | 'intermedio' | 'avanzado';

export const SKILL_LEVEL_LABELS_ES: Readonly<Record<SkillLevel, string>> = {
  inicio: 'Inicio',
  base: 'Base',
  intermedio: 'Intermedio',
  avanzado: 'Avanzado',
};

export interface ExerciseKnowledgeMeta {
  level: SkillLevel;
  readyWhen?: string;
}

export interface ProgressionPath {
  id: string;
  title: string;
  tabLabel?: string;
  subtitle: string;
  exerciseIds: readonly string[];
}

export type ExtraMovementSpec = Pick<
  CalisthenicsExercise,
  'name' | 'pattern' | 'primaryMuscles' | 'secondaryMuscles' | 'cue'
> &
  Partial<Pick<CalisthenicsExercise, 'equipment' | 'mode' | 'alias' | 'easierId' | 'harderId'>>;

export const PROGRESSION_PATHS: readonly ProgressionPath[] = [
  {
    id: 'push-h',
    title: 'Flexiones',
    subtitle: 'Empuje horizontal',
    exerciseIds: [
      'ex-wall-pushup', 'ex-incline-pushup', 'ex-knee-pushup', 'ex-pushup',
      'ex-diamond-pushup', 'ex-decline-pushup', 'ex-archer-pushup', 'ex-pseudo-planche-pushup',
    ],
  },
  {
    id: 'push-v',
    title: 'Hombros y fondos',
    tabLabel: 'Hombros',
    subtitle: 'Empuje vertical',
    exerciseIds: [
      'ex-bench-dip', 'ex-pike-pushup', 'ex-parallel-dip', 'ex-elevated-pike-pushup', 'ex-wall-handstand',
    ],
  },
  {
    id: 'pull-h',
    title: 'Remo',
    subtitle: 'Tirón horizontal',
    exerciseIds: [
      'ex-band-row', 'ex-high-australian-row', 'ex-australian-row', 'ex-elevated-australian-row', 'ex-archer-row',
    ],
  },
  {
    id: 'pull-v',
    title: 'Dominadas',
    subtitle: 'Tirón vertical',
    exerciseIds: [
      'ex-dead-hang', 'ex-scapular-pull', 'ex-assisted-pullup', 'ex-negative-pullup',
      'ex-chinup', 'ex-pullup', 'ex-chest-to-bar',
    ],
  },
  {
    id: 'legs',
    title: 'Piernas',
    subtitle: 'Fuerza de tren inferior',
    exerciseIds: [
      'ex-chair-squat', 'ex-squat', 'ex-reverse-lunge', 'ex-bulgarian-split-squat',
      'ex-shrimp-squat', 'ex-assisted-pistol',
    ],
  },
  {
    id: 'posterior',
    title: 'Glúteos y gemelos',
    tabLabel: 'Glúteos',
    subtitle: 'Cadena posterior',
    exerciseIds: ['ex-glute-bridge', 'ex-single-leg-bridge', 'ex-calf-raise'],
  },
  {
    id: 'core',
    title: 'Core y control',
    tabLabel: 'Core',
    subtitle: 'Estabilidad del tronco',
    exerciseIds: [
      'ex-bird-dog', 'ex-dead-bug', 'ex-incline-plank', 'ex-plank', 'ex-side-plank',
      'ex-hollow-hold', 'ex-hanging-knee-raise', 'ex-tuck-lsit', 'ex-hanging-leg-raise', 'ex-full-lsit',
    ],
  },
];

export const KNOWLEDGE_META: Readonly<Record<string, ExerciseKnowledgeMeta>> = {
  'ex-wall-pushup': { level: 'inicio', readyWhen: '3 × 12 cómodas y en bloque' },
  'ex-incline-pushup': { level: 'inicio', readyWhen: '3 × 12 en apoyo a la altura de la cadera' },
  'ex-knee-pushup': { level: 'inicio', readyWhen: '3 × 12 sin arquear la lumbar' },
  'ex-pushup': { level: 'base', readyWhen: '3 × 12 limpias con pecho cerca del suelo' },
  'ex-diamond-pushup': { level: 'intermedio', readyWhen: '3 × 10 sin molestias en codos' },
  'ex-decline-pushup': { level: 'intermedio', readyWhen: '3 × 10 con control en la bajada' },
  'ex-archer-pushup': { level: 'avanzado', readyWhen: '3 × 6 por lado sin girar la cadera' },
  'ex-pseudo-planche-pushup': { level: 'avanzado', readyWhen: '3 × 8 manteniendo hombros adelantados' },
  'ex-bench-dip': { level: 'inicio', readyWhen: '3 × 12 sin encoger hombros' },
  'ex-pike-pushup': { level: 'base', readyWhen: '3 × 10 llevando la cabeza por delante' },
  'ex-parallel-dip': { level: 'intermedio', readyWhen: '3 × 10 bajando controlado hasta 90°' },
  'ex-elevated-pike-pushup': { level: 'intermedio', readyWhen: '3 × 8 con torso casi vertical' },
  'ex-wall-handstand': { level: 'avanzado', readyWhen: '3 × 30 s empujando activo el suelo' },
  'ex-band-row': { level: 'inicio', readyWhen: '3 × 12 juntando escápulas atrás' },
  'ex-high-australian-row': { level: 'inicio', readyWhen: '3 × 12 sin balanceo' },
  'ex-australian-row': { level: 'base', readyWhen: '3 × 12 tocando barra con el pecho' },
  'ex-elevated-australian-row': { level: 'intermedio', readyWhen: '3 × 10 con pies sobre banco' },
  'ex-archer-row': { level: 'avanzado', readyWhen: '3 × 6 por lado sin rotar el tronco' },
  'ex-dead-hang': { level: 'inicio', readyWhen: '3 × 30 s con hombros firmes' },
  'ex-scapular-pull': { level: 'inicio', readyWhen: '3 × 10 con brazos estirados' },
  'ex-assisted-pullup': { level: 'inicio', readyWhen: '3 × 8 usando cada vez menos apoyo' },
  'ex-negative-pullup': { level: 'base', readyWhen: '3 × 5 bajando 4 s por repetición' },
  'ex-chinup': { level: 'base', readyWhen: '3 × 8 limpias sin impulso' },
  'ex-pullup': { level: 'intermedio', readyWhen: '3 × 8 con barbilla clara sobre barra' },
  'ex-chest-to-bar': { level: 'avanzado', readyWhen: '3 × 6 tocando el pecho alto' },
  'ex-chair-squat': { level: 'inicio', readyWhen: '3 × 12 subiendo sin balanceo' },
  'ex-squat': { level: 'base', readyWhen: '3 × 15 con talones firmes' },
  'ex-reverse-lunge': { level: 'base', readyWhen: '3 × 10 por pierna con estabilidad' },
  'ex-bulgarian-split-squat': { level: 'intermedio', readyWhen: '3 × 10 por pierna sin colapsar rodilla' },
  'ex-shrimp-squat': { level: 'avanzado', readyWhen: '3 × 6 por pierna tocando suave atrás' },
  'ex-assisted-pistol': { level: 'avanzado', readyWhen: '3 × 6 por pierna con mínimo apoyo' },
  'ex-glute-bridge': { level: 'inicio', readyWhen: '3 × 15 con pausa de 1 s arriba' },
  'ex-single-leg-bridge': { level: 'base', readyWhen: '3 × 10 por lado con pelvis nivelada' },
  'ex-calf-raise': { level: 'inicio', readyWhen: '3 × 15 con pausa arriba y bajada lenta' },
  'ex-bird-dog': { level: 'inicio', readyWhen: '3 × 10 alternas sin girar la cadera' },
  'ex-dead-bug': { level: 'base', readyWhen: '3 × 10 con lumbar pegada al suelo' },
  'ex-incline-plank': { level: 'inicio', readyWhen: '3 × 35 s respirando tranquilo' },
  'ex-plank': { level: 'base', readyWhen: '3 × 45 s con pelvis neutra' },
  'ex-side-plank': { level: 'base', readyWhen: '3 × 30 s por lado sin hundir cadera' },
  'ex-hollow-hold': { level: 'intermedio', readyWhen: '3 × 30 s sin despegar zona lumbar' },
  'ex-hanging-knee-raise': { level: 'intermedio', readyWhen: '3 × 10 sin balancearte en la barra' },
  'ex-tuck-lsit': { level: 'intermedio', readyWhen: '3 × 15 s empujando hombros abajo' },
  'ex-hanging-leg-raise': { level: 'avanzado', readyWhen: '3 × 8 con piernas estiradas y control' },
  'ex-full-lsit': { level: 'avanzado', readyWhen: '3 × 15 s con piernas rectas al frente' },
};

export const EXTRA_MOVEMENTS: Readonly<Record<string, ExtraMovementSpec>> = {
  'knee-pushup': {
    name: 'Flexiones de rodillas', alias: 'Knee push-up', pattern: 'push_h',
    primaryMuscles: ['chest', 'triceps'], secondaryMuscles: ['deltoids', 'abs'],
    cue: 'Apoya las rodillas y mantén hombros y cadera alineados mientras bajas.',
    easierId: 'ex-incline-pushup', harderId: 'ex-pushup',
  },
  'decline-pushup': {
    name: 'Flexiones declinadas', alias: 'Decline push-up', pattern: 'push_h', equipment: 'wall_bench',
    primaryMuscles: ['chest', 'deltoids'], secondaryMuscles: ['triceps', 'abs'],
    cue: 'Eleva los pies en un banco bajo, abdomen firme y baja el pecho entre las manos.',
    easierId: 'ex-diamond-pushup', harderId: 'ex-archer-pushup',
  },
  'archer-pushup': {
    name: 'Flexiones arqueras', alias: 'Archer push-up', pattern: 'push_h',
    primaryMuscles: ['chest', 'triceps'], secondaryMuscles: ['deltoids', 'abs'],
    cue: 'Abre más las manos. Baja cargando un brazo mientras el otro queda largo de apoyo.',
    easierId: 'ex-decline-pushup', harderId: 'ex-pseudo-planche-pushup',
  },
  'pseudo-planche-pushup': {
    name: 'Flexiones pseudo planche', alias: 'Pseudo planche push-up', pattern: 'push_h',
    primaryMuscles: ['deltoids', 'chest'], secondaryMuscles: ['triceps', 'abs', 'forearm'],
    cue: 'Inclina los hombros por delante de las muñecas y empuja sin perder la línea recta.',
    easierId: 'ex-archer-pushup',
  },
  'bench-dip': {
    name: 'Fondos en banco', alias: 'Bench dip', pattern: 'push_v', equipment: 'wall_bench',
    primaryMuscles: ['triceps', 'chest'], secondaryMuscles: ['deltoids'],
    cue: 'Manos firmes al borde del banco, espalda cerca y baja solo hasta un rango cómodo.',
    harderId: 'ex-pike-pushup',
  },
  'parallel-dip': {
    name: 'Fondos en paralelas', alias: 'Parallel bar dip', pattern: 'push_v', equipment: 'parallettes',
    primaryMuscles: ['chest', 'triceps'], secondaryMuscles: ['deltoids', 'abs'],
    cue: 'Hombros abajo, baja controlado hasta unos 90° en codos y empuja firme.',
    easierId: 'ex-pike-pushup', harderId: 'ex-elevated-pike-pushup',
  },
  'elevated-pike-pushup': {
    name: 'Pica con pies elevados', alias: 'Elevated pike push-up', pattern: 'push_v', equipment: 'wall_bench',
    primaryMuscles: ['deltoids', 'triceps'], secondaryMuscles: ['trapezius', 'chest', 'abs'],
    cue: 'Apoya los pies en un banco firme, mantén el torso casi vertical y controla la bajada.',
    easierId: 'ex-parallel-dip',
  },
  'wall-handstand': {
    name: 'Pino en pared', alias: 'Wall handstand hold', pattern: 'push_v', mode: 'hold', equipment: 'wall_bench',
    primaryMuscles: ['deltoids', 'triceps'], secondaryMuscles: ['trapezius', 'abs', 'forearm'],
    cue: 'Pecho hacia la pared si te sientes seguro. Empuja el suelo alto con los hombros y respira.',
  },
  'band-row': {
    name: 'Remo con banda', alias: 'Band row', pattern: 'pull_h', equipment: 'bands',
    primaryMuscles: ['upper-back', 'biceps'], secondaryMuscles: ['forearm', 'deltoids'],
    cue: 'Con la banda bien anclada, lleva los codos hacia atrás y vuelve con control.',
    harderId: 'ex-high-australian-row',
  },
  'high-australian-row': {
    name: 'Remo inclinado alto', alias: 'Incline inverted row', pattern: 'pull_h', equipment: 'pullup_bar',
    primaryMuscles: ['upper-back', 'biceps'], secondaryMuscles: ['forearm', 'deltoids'],
    cue: 'Usa una barra más alta para inclinar menos el cuerpo. Lleva el pecho hacia la barra.',
    easierId: 'ex-band-row', harderId: 'ex-australian-row',
  },
  'elevated-australian-row': {
    name: 'Remo pies elevados', alias: 'Elevated inverted row', pattern: 'pull_h', equipment: 'pullup_bar',
    primaryMuscles: ['upper-back', 'biceps'], secondaryMuscles: ['forearm', 'abs', 'lower-back'],
    cue: 'Apoya los pies sobre un banco para quedar paralelo al suelo y rema sin balancearte.',
    easierId: 'ex-australian-row', harderId: 'ex-archer-row',
  },
  'archer-row': {
    name: 'Remo arquero', alias: 'Archer row', pattern: 'pull_h', equipment: 'pullup_bar',
    primaryMuscles: ['upper-back', 'biceps'], secondaryMuscles: ['forearm', 'obliques'],
    cue: 'Tira con un brazo flexionado mientras el otro permanece recto asistiendo a un lado.',
    easierId: 'ex-elevated-australian-row',
  },
  'scapular-pull': {
    name: 'Tirón escapular', alias: 'Scapular pull-up', pattern: 'pull_v', equipment: 'pullup_bar',
    primaryMuscles: ['upper-back', 'trapezius'], secondaryMuscles: ['forearm', 'abs'],
    cue: 'Cuelga con brazos rectos, baja los hombros lejos de las orejas y sostén un segundo.',
    harderId: 'ex-assisted-pullup',
  },
  'negative-pullup': {
    name: 'Dominada negativa', alias: 'Negative pull-up', pattern: 'pull_v', equipment: 'pullup_bar',
    primaryMuscles: ['upper-back', 'biceps'], secondaryMuscles: ['forearm', 'abs'],
    cue: 'Sube con ayuda de un banco y baja despacio durante 3 a 5 segundos sin desplomarte.',
    easierId: 'ex-assisted-pullup', harderId: 'ex-chinup',
  },
  'chinup': {
    name: 'Dominada supina', alias: 'Chin-up', pattern: 'pull_v', equipment: 'pullup_bar',
    primaryMuscles: ['biceps', 'upper-back'], secondaryMuscles: ['forearm', 'abs'],
    cue: 'Palmas mirando hacia ti al ancho de hombros. Sube suave y baja extendiendo sin golpe.',
    easierId: 'ex-negative-pullup', harderId: 'ex-pullup',
  },
  'chest-to-bar': {
    name: 'Dominada pecho a barra', alias: 'Chest-to-bar pull-up', pattern: 'pull_v', equipment: 'pullup_bar',
    primaryMuscles: ['upper-back', 'biceps'], secondaryMuscles: ['forearm', 'trapezius'],
    cue: 'Tira con los codos hacia atrás y abajo buscando acercar la parte alta del pecho.',
    easierId: 'ex-pullup',
  },
  'reverse-lunge': {
    name: 'Zancada hacia atrás', alias: 'Reverse lunge', pattern: 'legs',
    primaryMuscles: ['quadriceps', 'gluteal'], secondaryMuscles: ['hamstring', 'calves'],
    cue: 'Da un paso atrás. Baja con control y vuelve empujando con el pie de delante.',
    easierId: 'ex-squat', harderId: 'ex-bulgarian-split-squat',
  },
  'bulgarian-split-squat': {
    name: 'Sentadilla búlgara', alias: 'Bulgarian split squat', pattern: 'legs', equipment: 'wall_bench',
    primaryMuscles: ['quadriceps', 'gluteal'], secondaryMuscles: ['hamstring', 'calves'],
    cue: 'Apoya el empeine atrás en un banco bajo. Baja vertical manteniendo la rodilla estable.',
    easierId: 'ex-reverse-lunge', harderId: 'ex-shrimp-squat',
  },
  'shrimp-squat': {
    name: 'Sentadilla camarón', alias: 'Shrimp squat', pattern: 'legs',
    primaryMuscles: ['quadriceps', 'gluteal'], secondaryMuscles: ['hamstring', 'calves'],
    cue: 'Sujeta un pie atrás y baja controlado hasta rozar el suelo con la rodilla trasera.',
    easierId: 'ex-bulgarian-split-squat', harderId: 'ex-assisted-pistol',
  },
  'assisted-pistol': {
    name: 'Pistola asistida', alias: 'Assisted pistol squat', pattern: 'legs', equipment: 'wall_bench',
    primaryMuscles: ['quadriceps', 'gluteal'], secondaryMuscles: ['hamstring', 'calves', 'abs'],
    cue: 'Apoya una mano en un marco o barra. Baja en una pierna con la otra estirada al frente.',
    easierId: 'ex-shrimp-squat',
  },
  'single-leg-bridge': {
    name: 'Puente a una pierna', alias: 'Single-leg glute bridge', pattern: 'legs',
    primaryMuscles: ['gluteal', 'hamstring'], secondaryMuscles: ['lower-back', 'abs'],
    cue: 'Eleva la cadera empujando con un solo talón sin dejar caer la pelvis hacia el lado libre.',
    easierId: 'ex-glute-bridge',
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
    harderId: 'ex-dead-bug',
  },
  'dead-bug': {
    name: 'Bicho muerto', alias: 'Dead bug', pattern: 'core',
    primaryMuscles: ['abs'], secondaryMuscles: ['obliques', 'lower-back'],
    cue: 'Boca arriba, espalda baja apoyada. Extiende brazo y pierna contrarios exhalando lento.',
    easierId: 'ex-bird-dog', harderId: 'ex-hanging-knee-raise',
  },
  'incline-plank': {
    name: 'Plancha inclinada', alias: 'Incline plank', mode: 'hold', pattern: 'core', equipment: 'wall_bench',
    primaryMuscles: ['abs', 'obliques'], secondaryMuscles: ['deltoids', 'gluteal'],
    cue: 'Apoya manos o antebrazos en un banco firme manteniendo el cuerpo en línea recta.',
    harderId: 'ex-plank',
  },
  'side-plank': {
    name: 'Plancha lateral', alias: 'Side plank', mode: 'hold', pattern: 'core',
    primaryMuscles: ['obliques'], secondaryMuscles: ['abs', 'gluteal', 'deltoids'],
    cue: 'Codo debajo del hombro. Eleva la cadera y respira. Cambia de lado en la siguiente serie.',
    easierId: 'ex-plank', harderId: 'ex-hollow-hold',
  },
  'hollow-hold': {
    name: 'Posición hueca', alias: 'Hollow body hold', mode: 'hold', pattern: 'core',
    primaryMuscles: ['abs', 'obliques'], secondaryMuscles: ['quadriceps'],
    cue: 'Pega la zona lumbar al suelo y sostén piernas y hombros elevados sin arquear la espalda.',
    easierId: 'ex-side-plank', harderId: 'ex-tuck-lsit',
  },
  'hanging-knee-raise': {
    name: 'Rodillas colgado', alias: 'Hanging knee raise', pattern: 'core', equipment: 'pullup_bar',
    primaryMuscles: ['abs', 'obliques'], secondaryMuscles: ['forearm'],
    cue: 'Cuelga firme sin balanceo y sube las rodillas hacia el pecho enrollando suave la pelvis.',
    easierId: 'ex-dead-bug', harderId: 'ex-hanging-leg-raise',
  },
  'hanging-leg-raise': {
    name: 'Piernas colgado', alias: 'Hanging leg raise', pattern: 'core', equipment: 'pullup_bar',
    primaryMuscles: ['abs', 'obliques'], secondaryMuscles: ['forearm', 'quadriceps'],
    cue: 'Sube las piernas estiradas con control y baja despacio evitando columpiarte.',
    easierId: 'ex-hanging-knee-raise',
  },
  'tuck-lsit': {
    name: 'L-sit recogido', alias: 'Tuck L-sit', mode: 'hold', pattern: 'core', equipment: 'parallettes',
    primaryMuscles: ['abs', 'triceps'], secondaryMuscles: ['deltoids', 'quadriceps'],
    cue: 'Empuja hacia abajo en paralelas o suelo, deprime hombros y eleva rodillas al pecho.',
    easierId: 'ex-hollow-hold', harderId: 'ex-full-lsit',
  },
  'full-lsit': {
    name: 'L-sit completo', alias: 'L-sit hold', mode: 'hold', pattern: 'core', equipment: 'parallettes',
    primaryMuscles: ['abs', 'quadriceps'], secondaryMuscles: ['triceps', 'deltoids'],
    cue: 'Hombros lejos de las orejas, brazos bloqueados y piernas estiradas al frente.',
    easierId: 'ex-tuck-lsit',
  },
};
