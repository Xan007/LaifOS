import type {
  MovementPattern,
  MuscleGroup,
  TrainingEquipment,
  TrainingWikiCategory,
} from "./training.ts";

export const MUSCLE_LABELS_ES: Record<MuscleGroup, string> = {
  chest: "Pecho",
  deltoids: "Hombros",
  triceps: "Tríceps",
  "upper-back": "Espalda alta",
  trapezius: "Trapecio",
  biceps: "Bíceps",
  forearm: "Antebrazo",
  "lower-back": "Zona lumbar",
  abs: "Abdomen",
  obliques: "Oblicuos",
  gluteal: "Glúteos",
  quadriceps: "Cuádriceps",
  hamstring: "Isquios",
  calves: "Gemelos",
};

export const MUSCLE_SIDES: Record<MuscleGroup, "front" | "back" | "both"> = {
  chest: "front",
  deltoids: "both",
  triceps: "back",
  "upper-back": "back",
  trapezius: "both",
  biceps: "front",
  forearm: "both",
  "lower-back": "back",
  abs: "front",
  obliques: "front",
  gluteal: "back",
  quadriceps: "front",
  hamstring: "back",
  calves: "both",
};

export const MOVEMENT_PATTERN_LABELS_ES: Record<MovementPattern, string> = {
  push_h: "Empuje horizontal",
  push_v: "Empuje vertical",
  pull_v: "Tirón vertical",
  pull_h: "Tirón horizontal",
  legs: "Piernas",
  core: "Core",
  mobility: "Movilidad",
  other: "Otro",
};

export const TRAINING_EQUIPMENT_LABELS_ES: Record<TrainingEquipment, string> = {
  none: "Solo suelo",
  pullup_bar: "Barra",
  rings: "Anillas",
  parallettes: "Paralelas",
  wall_bench: "Banco o pared",
  bands: "Bandas",
  jump_rope: "Cuerda",
  other: "Otro",
};

export const TRAINING_WIKI_CATEGORY_LABELS_ES: Record<TrainingWikiCategory, string> = {
  routines: "Rutinas",
  muscles: "Músculos",
  progression: "Progresiones",
  recovery: "Descanso",
  personal: "Mis notas",
};
