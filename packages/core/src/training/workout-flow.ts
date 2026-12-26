export type WorkoutExecutionStyle = "sets" | "circuit";

export interface FlowSetItem {
  repsOrSec: number;
  completed: boolean;
}

export interface FlowExerciseItem {
  sets: readonly FlowSetItem[];
}

export type DotState = "done" | "current" | "pending";

export interface WorkoutRoundSummary {
  mode: WorkoutExecutionStyle;
  currentNumber: number;
  totalCount: number;
  completedCount: number;
  dots: DotState[];
  activeSetIdx: number;
  allFinished: boolean;
}

export type CircuitAdvanceDecision =
  | { action: "jump"; targetIdx: number; roundCompleted: false }
  | { action: "rest"; targetIdx: number; nextExerciseIdx: number; nextRoundNumber: number; roundCompleted: true }
  | { action: "finished_all"; targetIdx: number; roundCompleted: true };

/**
 * Computes round/set progress dots and counters for both 'sets' (Por ejercicio)
 * and 'circuit' (Rotando) workout execution styles.
 */
export function computeWorkoutRoundState(
  items: readonly FlowExerciseItem[],
  focusIdx: number,
  style: WorkoutExecutionStyle,
): WorkoutRoundSummary {
  if (items.length === 0) {
    return { mode: style, currentNumber: 1, totalCount: 1, completedCount: 0, dots: ["current"], activeSetIdx: 0, allFinished: false };
  }

  const safeIdx = Math.max(0, Math.min(focusIdx, items.length - 1));
  const currentItem = items[safeIdx]!;

  if (style === "circuit") {
    const totalCount = Math.max(1, ...items.map((it) => it.sets.length));
    let completedCount = 0;
    const dots: DotState[] = [];
    for (let r = 0; r < totalCount; r += 1) {
      const roundDone = items.every((it) => (r < it.sets.length ? Boolean(it.sets[r]?.completed) : true));
      if (roundDone) completedCount += 1;
      dots.push(roundDone ? "done" : "pending");
    }
    const firstOpenRound = dots.findIndex((d) => d !== "done");
    const allFinished = firstOpenRound < 0;
    const currentRoundIdx = allFinished ? totalCount - 1 : firstOpenRound;
    if (!allFinished) dots[currentRoundIdx] = "current";

    const firstPendingInFocused = currentItem.sets.findIndex((s) => !s.completed);
    const activeSetIdx =
      firstPendingInFocused >= 0
        ? firstPendingInFocused
        : Math.max(0, currentItem.sets.length - 1);

    return {
      mode: "circuit",
      currentNumber: allFinished ? totalCount : currentRoundIdx + 1,
      totalCount,
      completedCount,
      dots,
      activeSetIdx,
      allFinished,
    };
  }

  const totalCount = Math.max(1, currentItem.sets.length);
  const completedCount = currentItem.sets.filter((s) => s.completed).length;
  const firstPending = currentItem.sets.findIndex((s) => !s.completed);
  const allFinished = items.every((it) => it.sets.every((s) => s.completed));
  const dots: DotState[] = currentItem.sets.map((s, idx) =>
    s.completed ? "done" : idx === firstPending ? "current" : "pending",
  );
  return {
    mode: "sets",
    currentNumber: firstPending >= 0 ? firstPending + 1 : totalCount,
    totalCount,
    completedCount,
    dots,
    activeSetIdx: firstPending >= 0 ? firstPending : Math.max(0, totalCount - 1),
    allFinished,
  };
}

/**
 * Decides the next step after marking `completedSetIdx` done in 'circuit' (Rotando) mode:
 * - Jumps immediately to the next exercise in the same round if any remain.
 * - On closing the round, advances to round N+1 back at exercise 1 and starts rest.
 * - Returns 'finished_all' when every round of every exercise is completed.
 */
export function resolveCircuitPostSetAdvance(
  items: readonly FlowExerciseItem[],
  currentIdx: number,
  completedSetIdx: number,
): CircuitAdvanceDecision {
  if (items.length === 0) return { action: "finished_all", targetIdx: 0, roundCompleted: true };

  // 1. Scan forward from currentIdx + 1 in the same round
  for (let i = currentIdx + 1; i < items.length; i += 1) {
    const s = items[i]?.sets[completedSetIdx];
    if (s && !s.completed) return { action: "jump", targetIdx: i, roundCompleted: false };
  }
  // 2. Scan wrapped indices 0 .. currentIdx - 1 in the same round
  for (let i = 0; i < currentIdx; i += 1) {
    const s = items[i]?.sets[completedSetIdx];
    if (s && !s.completed) return { action: "jump", targetIdx: i, roundCompleted: false };
  }

  // 3. Round completed: check if any exercise has a remaining incomplete set
  const firstIncompleteIdx = items.findIndex((it) => it.sets.some((s) => !s.completed));
  if (firstIncompleteIdx >= 0) {
    return {
      action: "rest",
      targetIdx: firstIncompleteIdx,
      nextExerciseIdx: firstIncompleteIdx,
      nextRoundNumber: completedSetIdx + 2,
      roundCompleted: true,
    };
  }

  return { action: "finished_all", targetIdx: currentIdx, roundCompleted: true };
}

/**
 * Quick +1 / -1 correction for rounds (in 'circuit' mode) or sets (in 'sets' mode)
 * when the user forgot to tap or tapped once too many.
 */
export function adjustWorkoutCount<T extends { sets: Array<{ repsOrSec: number; completed: boolean }> }>(
  items: readonly T[],
  focusIdx: number,
  style: WorkoutExecutionStyle,
  delta: 1 | -1,
): T[] {
  if (items.length === 0) return [...items];

  if (style === "circuit") {
    const maxRounds = Math.max(1, ...items.map((it) => it.sets.length));
    if (delta === 1) {
      let targetRound = -1;
      for (let r = 0; r < maxRounds; r += 1) {
        if (items.some((it) => r < it.sets.length && !it.sets[r]!.completed)) {
          targetRound = r;
          break;
        }
      }
      if (targetRound >= 0) {
        return items.map((it) => ({
          ...it,
          sets: it.sets.map((s, idx) => (idx === targetRound ? { ...s, completed: true } : s)),
        }));
      }
      // All rounds already done: append 1 completed round to every exercise
      return items.map((it) => {
        const last = it.sets[it.sets.length - 1];
        return {
          ...it,
          sets: [...it.sets, { repsOrSec: last?.repsOrSec ?? 8, completed: true }],
        };
      });
    }

    // delta === -1: unmark the highest round that has any completed set
    let lastCompletedRound = -1;
    for (let r = maxRounds - 1; r >= 0; r -= 1) {
      if (items.some((it) => r < it.sets.length && it.sets[r]!.completed)) {
        lastCompletedRound = r;
        break;
      }
    }
    if (lastCompletedRound < 0) return [...items];
    return items.map((it) => ({
      ...it,
      sets: it.sets.map((s, idx) => (idx === lastCompletedRound ? { ...s, completed: false } : s)),
    }));
  }

  // 'sets' mode: adjust only focused exercise
  return items.map((it, idx) => {
    if (idx !== focusIdx) return it;
    if (delta === 1) {
      const nextPending = it.sets.findIndex((s) => !s.completed);
      if (nextPending >= 0) {
        return {
          ...it,
          sets: it.sets.map((s, si) => (si === nextPending ? { ...s, completed: true } : s)),
        };
      }
      const last = it.sets[it.sets.length - 1];
      return { ...it, sets: [...it.sets, { repsOrSec: last?.repsOrSec ?? 8, completed: true }] };
    }
    let lastDone = -1;
    for (let si = it.sets.length - 1; si >= 0; si -= 1) {
      if (it.sets[si]!.completed) {
        lastDone = si;
        break;
      }
    }
    if (lastDone < 0) return it;
    return {
      ...it,
      sets: it.sets.map((s, si) => (si === lastDone ? { ...s, completed: false } : s)),
    };
  });
}

export * from "./workout-flow-helpers.ts";
