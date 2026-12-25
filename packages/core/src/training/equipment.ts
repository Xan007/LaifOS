import {
  TRAINING_EQUIPMENT_LABELS_ES,
  type CalisthenicsExercise,
  type TrainingEquipment,
  type WorkoutTemplate,
  type WorkoutTemplateExercise,
} from "../schemas/training.ts";

/** `null` means all equipment is available today. */
export type TodayEquipmentSelection = readonly TrainingEquipment[] | null;

export interface TodayEquipmentPreset {
  id: "all" | "floor" | "park";
  label: string;
  equipment: TodayEquipmentSelection;
}

export const TODAY_EQUIPMENT_PRESETS: readonly TodayEquipmentPreset[] = [
  { id: "all", label: "Todo", equipment: null },
  { id: "floor", label: "Solo suelo (casa)", equipment: ["none"] },
  { id: "park", label: "Parque", equipment: ["none", "pullup_bar", "parallettes"] },
];

export const SELECTABLE_TODAY_EQUIPMENT: readonly TrainingEquipment[] = [
  "none",
  "pullup_bar",
  "parallettes",
  "rings",
  "wall_bench",
  "bands",
  "jump_rope",
];

export function isExerciseCompatibleWithEquipment(
  exercise: Pick<CalisthenicsExercise, "equipment">,
  todayEquipment: TodayEquipmentSelection,
): boolean {
  if (todayEquipment === null) return true;
  if (exercise.equipment === "none") return true;
  return todayEquipment.includes(exercise.equipment);
}

export interface IncompatibleTemplateExercise {
  templateIndex: number;
  item: WorkoutTemplateExercise;
  exercise: CalisthenicsExercise;
}

export function findIncompatibleExercises(
  template: WorkoutTemplate,
  exercises: readonly CalisthenicsExercise[],
  todayEquipment: TodayEquipmentSelection,
): IncompatibleTemplateExercise[] {
  if (todayEquipment === null) return [];
  const exById = new Map(exercises.map((e) => [e.id, e]));
  const result: IncompatibleTemplateExercise[] = [];
  template.exercises.forEach((item, templateIndex) => {
    const exercise = exById.get(item.exerciseId);
    if (exercise && !isExerciseCompatibleWithEquipment(exercise, todayEquipment)) {
      result.push({ templateIndex, item, exercise });
    }
  });
  return result;
}

export function suggestCompatibleReplacements(
  target: CalisthenicsExercise,
  allExercises: readonly CalisthenicsExercise[],
  todayEquipment: TodayEquipmentSelection,
  excludeIds?: ReadonlySet<string>,
): CalisthenicsExercise[] {
  const targetMuscles = new Set(target.primaryMuscles);
  const scored: Array<{ ex: CalisthenicsExercise; score: number }> = [];

  for (const ex of allExercises) {
    if (ex.id === target.id) continue;
    if (excludeIds?.has(ex.id)) continue;
    if (!isExerciseCompatibleWithEquipment(ex, todayEquipment)) continue;

    const samePattern = target.pattern !== "other" && ex.pattern === target.pattern;
    const overlapCount = ex.primaryMuscles.filter((m) => targetMuscles.has(m)).length;
    const score = (samePattern ? 10 : 0) + overlapCount * 3;
    scored.push({ ex, score });
  }

  return scored
    .sort((a, b) => b.score - a.score || a.ex.name.localeCompare(b.ex.name, "es"))
    .map((entry) => entry.ex);
}

export function buildTodayAdjustedTemplate(
  template: WorkoutTemplate,
  overrides: Readonly<Record<number, string>>,
): WorkoutTemplate {
  const keys = Object.keys(overrides);
  if (keys.length === 0) return template;
  return {
    ...template,
    exercises: template.exercises.map((item, idx) => {
      const replacementId = overrides[idx];
      return replacementId ? { ...item, exerciseId: replacementId } : item;
    }),
  };
}

function sameEquipmentSet(
  a: TodayEquipmentSelection,
  b: TodayEquipmentSelection,
): boolean {
  if (a === null || b === null) return a === b;
  const setA = new Set(a);
  const setB = new Set(b);
  if (setA.size !== setB.size) return false;
  for (const item of setA) {
    if (!setB.has(item)) return false;
  }
  return true;
}

export function formatTodayEquipmentLabel(todayEquipment: TodayEquipmentSelection): string {
  if (todayEquipment === null) return "Equipo: Todo";
  if (sameEquipmentSet(todayEquipment, ["none"])) return "Hoy: Solo suelo";
  if (sameEquipmentSet(todayEquipment, ["none", "pullup_bar", "parallettes"])) {
    return "Hoy: Parque";
  }
  const unique = Array.from(new Set(todayEquipment));
  if (unique.length === 0) return "Hoy: Solo suelo";
  if (unique.length <= 2) {
    return `Hoy: ${unique.map((eq) => TRAINING_EQUIPMENT_LABELS_ES[eq]).join(", ")}`;
  }
  return `Hoy: ${unique.length} equipos`;
}
