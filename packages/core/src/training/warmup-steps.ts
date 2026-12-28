import type { WarmupStep } from "../schemas/training.ts";

export const UPPER_PUSH_STEPS: readonly WarmupStep[] = [
  {
    id: "auto-push-1",
    name: "Círculos de muñecas",
    durationSeconds: 35,
    cue: "En cuatro apoyos o de pie, gira suavemente en ambos sentidos sin dolor.",
    transitionSeconds: 5,
  },
  {
    id: "auto-push-2",
    name: "Círculos de hombros y brazos",
    durationSeconds: 35,
    cue: "Movimientos amplios y fluidos hacia adelante y atrás, cuello relajado.",
    transitionSeconds: 5,
  },
  {
    id: "auto-push-3",
    name: "Protracción escapular en cuadrupedia",
    durationSeconds: 40,
    cue: "Empuja el suelo separando escápulas y vuelve despacio con respiración lenta.",
    transitionSeconds: 5,
  },
  {
    id: "auto-push-4",
    name: "Rotación torácica",
    durationSeconds: 40,
    cue: "Abre el pecho hacia cada lado siguiendo la mano con la mirada.",
    transitionSeconds: 5,
  },
  {
    id: "auto-push-5",
    name: "Activación suave de empuje y core",
    durationSeconds: 30,
    cue: "Plancha alta o flexiones muy ligeras para despertar pecho, hombros y abdomen.",
    transitionSeconds: 5,
  },
];

export const UPPER_PULL_STEPS: readonly WarmupStep[] = [
  {
    id: "auto-pull-1",
    name: "Círculos de muñecas y antebrazos",
    durationSeconds: 35,
    cue: "Gira muñecas y abre y cierra manos suavemente para preparar el agarre.",
    transitionSeconds: 5,
  },
  {
    id: "auto-pull-2",
    name: "Círculos de hombros y brazos",
    durationSeconds: 35,
    cue: "Movimientos amplios hacia atrás y adelante, manteniendo el cuello suelto.",
    transitionSeconds: 5,
  },
  {
    id: "auto-pull-3",
    name: "Retracción escapular y gato-vaca",
    durationSeconds: 40,
    cue: "Junta y baja las escápulas sin encoger hombros, acompañando con la respiración.",
    transitionSeconds: 5,
  },
  {
    id: "auto-pull-4",
    name: "Rotación torácica",
    durationSeconds: 40,
    cue: "Abre el pecho hacia cada lado siguiendo la mano con la mirada.",
    transitionSeconds: 5,
  },
  {
    id: "auto-pull-5",
    name: "Activación suave de espalda y escápulas",
    durationSeconds: 30,
    cue: "Colgado suave o remos ligeros para despertar dorsal, escápulas y bíceps.",
    transitionSeconds: 5,
  },
];

export const UPPER_CORE_STEPS: readonly WarmupStep[] = [
  {
    id: "auto-core-1",
    name: "Respiración y activación abdominal",
    durationSeconds: 35,
    cue: "Exhala largo llevando costillas hacia abajo y sostén el abdomen suave.",
    transitionSeconds: 5,
  },
  {
    id: "auto-core-2",
    name: "Gato-vaca y movilidad lumbar",
    durationSeconds: 40,
    cue: "Alterna flexión y extensión suave de columna sin forzar la zona baja.",
    transitionSeconds: 5,
  },
  {
    id: "auto-core-3",
    name: "Rotación torácica",
    durationSeconds: 35,
    cue: "Gira el torso lento manteniendo la cadera estable.",
    transitionSeconds: 5,
  },
  {
    id: "auto-core-4",
    name: "Bicho muerto suave",
    durationSeconds: 40,
    cue: "Extiende brazo y pierna contrarios manteniendo la espalda pegada al suelo.",
    transitionSeconds: 5,
  },
  {
    id: "auto-core-5",
    name: "Activación suave de plancha y core",
    durationSeconds: 30,
    cue: "Plancha corta con pelvis neutra y hombros lejos de las orejas.",
    transitionSeconds: 5,
  },
];

export const UPPER_MIXED_STEPS: readonly WarmupStep[] = [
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
    cue: "Alterna empuje y retracción de escápulas con respiración tranquila.",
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
    name: "Activación suave de tren superior",
    durationSeconds: 30,
    cue: "Unas repeticiones muy ligeras de tu primer movimiento para entrar en calor.",
    transitionSeconds: 5,
  },
];

export const LOWER_STEPS: readonly WarmupStep[] = [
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

export const FULL_STEPS: readonly WarmupStep[] = [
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
