import type { CalisthenicsExercise, MuscleGroup, WorkoutTemplate } from "../schemas/training.ts";
import type { MuscleReadinessMap } from "./fatigue.ts";

/** Relative load index for this routine only. Secondary work uses the same weight as the fatigue model. */
export function routineReadiness(
  template: WorkoutTemplate,
  exercises: readonly CalisthenicsExercise[],
  map: MuscleReadinessMap,
) {
  const byId = new Map(exercises.filter(ex => !ex.deletedAt).map(ex => [ex.id, ex]));
  const primary = new Set<MuscleGroup>();
  const weights = new Map<MuscleGroup, number>();
  if (template.kind === "mobility") return null;
  for (const item of template.exercises) {
    const ex = byId.get(item.exerciseId);
    if (!ex || (!ex.primaryMuscles.length && ex.pattern !== "mobility")) return null;
    for (const muscle of new Set([...ex.primaryMuscles, ...ex.secondaryMuscles])) {
      const factor = ex.primaryMuscles.includes(muscle) ? 1 : 0.45;
      if (factor === 1) primary.add(muscle);
      weights.set(muscle, (weights.get(muscle) ?? 0) + item.targetSets * factor);
    }
  }
  const muscles = [...weights.keys()];
  if (!muscles.length || muscles.some(m => !map[m])) return null;
  let load = 0;
  let total = 0;
  for (const [muscle, weight] of weights) {
    load += weight * Math.min(100, map[muscle].score);
    total += weight;
  }
  const byLoad = muscles.sort((a, b) => map[b].score - map[a].score);
  const pain = byLoad.filter(m => map[m].state === "pain");
  const tired = byLoad.filter(m => map[m].state === "fatigued");
  const recovering = byLoad.filter(m => map[m].state === "recovering");
  const primaryTired = tired.filter(m => primary.has(m));
  const primaryRecovering = recovering.filter(m => primary.has(m));
  return {
    primaryTired, primaryRecovering, primary: [...primary],
    score: Math.round(100 - load / Math.max(1, total)),
    pain, tired, recovering, muscles,
    rank: pain.length ? 3 : primaryTired.length ? 2 : primaryRecovering.length || tired.length ? 1 : 0,
  };
}

export function fresherRoutine(
  selected: WorkoutTemplate,
  candidates: readonly WorkoutTemplate[],
  exercises: readonly CalisthenicsExercise[],
  map: MuscleReadinessMap,
) {
  const current = routineReadiness(selected, exercises, map);
  if (!current?.rank) return null;
  let best = current;
  let choice: WorkoutTemplate | null = null;
  for (const candidate of candidates) {
    if (candidate.id === selected.id || candidate.archived || candidate.deletedAt) continue;
    const fit = routineReadiness(candidate, exercises, map);
    if (!fit || fit.pain.length || fit.primaryTired.length) continue;
    if (fit.rank < best.rank || (fit.rank === best.rank && fit.score > best.score)) {
      best = fit;
      choice = candidate;
    }
  }
  return choice;
}
