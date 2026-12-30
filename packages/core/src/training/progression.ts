import type {
  CalisthenicsExercise,
  WorkoutEntryLog,
  WorkoutSession,
  WorkoutTemplate,
  WorkoutTemplateExercise,
} from "../schemas/training.ts";

export type ProgressionSuggestionKind = "increase_target" | "upgrade_variant" | "add_tempo";

export interface ProgressionSuggestion {
  exerciseId: string;
  exerciseName: string;
  kind: ProgressionSuggestionKind;
  summaryEs: string;
  detailEs: string;
  suggestedTargetRepsOrSec?: number;
  suggestedExerciseId?: string;
  suggestedExerciseName?: string;
  suggestedTempo?: string;
}

export interface ProgressionInput {
  session: WorkoutSession;
  template?: WorkoutTemplate | null;
  exercises: readonly CalisthenicsExercise[];
  priorSessions: readonly WorkoutSession[];
}

export function defaultRepRangeMax(exercise?: CalisthenicsExercise): number {
  if (exercise?.mode === "hold") return 45;
  if (exercise?.pattern === "pull_v" || exercise?.pattern === "pull_h") return 10;
  return 12;
}

function getCompletedValues(entry: WorkoutEntryLog): number[] {
  return entry.sets.filter((s) => s.completed && s.repsOrSec > 0).map((s) => s.repsOrSec);
}

function findPreviousStrengthEntry(
  exerciseId: string,
  currentSession: WorkoutSession,
  priorSessions: readonly WorkoutSession[],
): WorkoutEntryLog | null {
  const currentTs = Date.parse(currentSession.finishedAt);
  const candidates = priorSessions
    .filter((s) => !s.deletedAt && s.id !== currentSession.id && s.kind !== "mobility")
    .filter((s) => {
      const ts = Date.parse(s.finishedAt);
      return Number.isFinite(ts) && (!Number.isFinite(currentTs) || ts <= currentTs);
    })
    .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt));

  for (const s of candidates) {
    const found = s.entries.find((e) => e.exerciseId === exerciseId);
    if (found && getCompletedValues(found).length > 0) return found;
  }
  return null;
}

function clearedTopRange(
  entry: WorkoutEntryLog,
  targetSets: number,
  top: number,
  requireExplicitEffort: boolean,
): boolean {
  if (entry.effort === "failure" || entry.sets.some(s => s.completed && s.effort === "hard")) return false;
  if (requireExplicitEffort && entry.effort !== "easy" && entry.effort !== "target") return false;
  const completed = getCompletedValues(entry);
  if (completed.length < Math.max(1, targetSets)) return false;
  return completed.every((v) => v >= top);
}

const KIND_PRIORITY: Record<ProgressionSuggestionKind, number> = {
  upgrade_variant: 0,
  add_tempo: 1,
  increase_target: 2,
};

/**
 * Calibrated progression engine based on sustainable effort (1–2 RIR / technical failure).
 * Returns at most 2 quiet, optional suggestions for the session summary screen.
 */
export function computeProgressionSuggestions({
  session,
  template,
  exercises,
  priorSessions,
}: ProgressionInput): ProgressionSuggestion[] {
  if (session.kind === "mobility" || session.deletedAt) return [];

  const exById = new Map(exercises.map((e) => [e.id, e]));
  const tplItemByExId = new Map<string, WorkoutTemplateExercise>();
  if (template) {
    for (const item of template.exercises) {
      if (!tplItemByExId.has(item.exerciseId)) tplItemByExId.set(item.exerciseId, item);
    }
  }

  const suggestions: ProgressionSuggestion[] = [];

  for (const entry of session.entries) {
    const completed = getCompletedValues(entry);
    if (completed.length === 0) continue;

    // Sustainable protection: technical failure never triggers an automatic progression bump.
    if (entry.effort === "failure" || entry.sets.some(s => s.completed && s.effort === "hard")) continue;

    const ex = exById.get(entry.exerciseId);
    const tplItem = tplItemByExId.get(entry.exerciseId);
    const exerciseName = entry.exerciseName ?? ex?.name ?? "Ejercicio";
    const isHold = ex?.mode === "hold";
    const isPull = ex?.pattern === "pull_v" || ex?.pattern === "pull_h";
    const targetSets = tplItem?.targetSets ?? entry.sets.length;
    const targetRepsOrSec = tplItem?.targetRepsOrSec ?? completed[0]!;
    const minDone = Math.min(...completed);
    const allTargetSetsDone = completed.length >= targetSets;
    const allHitTarget = allTargetSetsDone && minDone >= targetRepsOrSec;
    const exceededTarget = allHitTarget && completed.some((v) => v > targetRepsOrSec);
    const top = tplItem?.repRangeMax ?? defaultRepRangeMax(ex);

    if (clearedTopRange(entry, targetSets, top, true)) {
      const prev = findPreviousStrengthEntry(entry.exerciseId, session, priorSessions);
      const prevCleared = prev ? clearedTopRange(prev, targetSets, top, true) : false;

      if (prevCleared) {
        const harder = ex?.harderId ? exById.get(ex.harderId) : undefined;
        if (harder && !harder.deletedAt && harder.mode === ex?.mode) {
          suggestions.push({
            exerciseId: entry.exerciseId,
            exerciseName,
            kind: "upgrade_variant",
            summaryEs: `Probar ${harder.name}`,
            detailEs: `Llevas 2 sesiones con todas las series de al menos ${top}${isHold ? " s" : " reps"} en ${exerciseName}.`,
            suggestedExerciseId: harder.id,
            suggestedExerciseName: harder.name,
          });
          continue;
        }
        if (isHold || tplItem?.tempo === "3-1-1") continue;
        suggestions.push({
          exerciseId: entry.exerciseId,
          exerciseName,
          kind: "add_tempo",
          summaryEs: `Bajada controlada de 3 s en ${exerciseName}`,
          detailEs: `Completaste ${top}${isHold ? " s" : " reps"} en 2 sesiones seguidas.`,
          suggestedTempo: "3-1-1",
        });
        continue;
      }
    }

    if (allHitTarget && entry.effort === "easy") {
      const delta = isHold ? 5 : isPull ? 1 : 2;
      const nextTarget = Math.min(tplItem?.repRangeMax ?? 600, Math.max(targetRepsOrSec, minDone) + delta);
      if (nextTarget <= targetRepsOrSec) continue;
      suggestions.push({
        exerciseId: entry.exerciseId,
        exerciseName,
        kind: "increase_target",
        summaryEs: `Subir ${exerciseName} a ${nextTarget}${isHold ? " s" : " reps"}`,
        detailEs: "Completaste todas las series sobrado.",
        suggestedTargetRepsOrSec: nextTarget,
      });
    } else if (exceededTarget && entry.effort === "target") {
      const delta = isHold ? 5 : 1;
      const nextTarget = Math.min(tplItem?.repRangeMax ?? 600, Math.max(targetRepsOrSec + delta, minDone));
      if (nextTarget <= targetRepsOrSec) continue;
      suggestions.push({
        exerciseId: entry.exerciseId,
        exerciseName,
        kind: "increase_target",
        summaryEs: `Subir ${exerciseName} a ${nextTarget}${isHold ? " s" : " reps"}`,
        detailEs: "Superaste el objetivo en al menos una serie.",
        suggestedTargetRepsOrSec: nextTarget,
      });
    }
  }

  return suggestions
    .sort((a, b) => KIND_PRIORITY[a.kind] - KIND_PRIORITY[b.kind])
    .slice(0, 2);
}
