import type {
  CalisthenicsExercise,
  DailyWellbeing,
  DailyWellbeingStatus,
  TrainingSettings,
  WorkoutTemplate,
} from "../schemas/training.ts";

export const FREE_SESSION_TEMPLATE_ID = "free-session";

export function getLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function resolveTodayWellbeing(
  settings?: Pick<TrainingSettings, "dailyWellbeing">,
  now: Date = new Date(),
): DailyWellbeingStatus {
  const entry = settings?.dailyWellbeing;
  if (!entry) return "normal";
  if (entry.date !== getLocalDateKey(now)) return "normal";
  return entry.status;
}

export function createDailyWellbeing(
  status: DailyWellbeingStatus,
  now: Date = new Date(),
): DailyWellbeing {
  return {
    date: getLocalDateKey(now),
    status,
  };
}

/**
 * Returns a lighter, today-only copy of a workout template without mutating the original.
 * Caps sets at 2, reduces reps/seconds by ~20%, and swaps to `easierId` when available.
 */
export function buildShortSessionTemplate(
  template: WorkoutTemplate,
  exercises: readonly CalisthenicsExercise[],
): WorkoutTemplate {
  const exById = new Map(exercises.map((e) => [e.id, e]));
  return {
    ...template,
    name: `${template.name.slice(0, 112)} (suave)`,
    exercises: template.exercises.map((item) => {
      const ex = exById.get(item.exerciseId);
      const candidate = ex?.easierId ? exById.get(ex.easierId) : undefined;
      const easier = candidate && !candidate.deletedAt && candidate.mode === ex?.mode ? candidate.id : item.exerciseId;
      return {
        ...item,
        exerciseId: easier,
        targetSets: Math.min(2, Math.max(1, item.targetSets)),
        targetRepsOrSec: Math.max(1, Math.round(item.targetRepsOrSec * 0.8)),
      };
    }),
  };
}

/**
 * Ephemeral template for an improvised free session with no saved routine required.
 */
export function buildFreeSessionTemplate(
  nowIso: string = new Date().toISOString(),
): WorkoutTemplate {
  return {
    id: FREE_SESSION_TEMPLATE_ID,
    name: "Entreno libre",
    kind: "strength",
    orderIndex: 0,
    exercises: [],
    mediaLinks: [],
    executionStyle: "sets",
    archived: false,
    createdAt: nowIso,
    updatedAt: nowIso,
    deletedAt: null,
  };
}
