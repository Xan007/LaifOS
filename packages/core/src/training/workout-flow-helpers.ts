import {
  resolveCircuitPostSetAdvance,
  type FlowExerciseItem,
  type WorkoutExecutionStyle,
  type WorkoutRoundSummary,
} from "./workout-flow.ts";

/**
 * Finds the best exercise index to focus when toggling between 'sets' (Uno a uno)
 * and 'circuit' (Rotando) mid-session without losing any completed set.
 */
export function resolveFocusAfterStyleSwitch(
  items: readonly FlowExerciseItem[],
  currentFocusIdx: number,
  nextStyle: WorkoutExecutionStyle,
): number {
  if (items.length === 0) return 0;
  const safeIdx = Math.max(0, Math.min(currentFocusIdx, items.length - 1));

  if (nextStyle === "circuit") {
    const maxRounds = Math.max(1, ...items.map((it) => it.sets.length));
    for (let r = 0; r < maxRounds; r += 1) {
      if (r < items[safeIdx]!.sets.length && !items[safeIdx]!.sets[r]!.completed) {
        return safeIdx;
      }
      for (let i = safeIdx + 1; i < items.length; i += 1) {
        if (r < items[i]!.sets.length && !items[i]!.sets[r]!.completed) return i;
      }
      for (let i = 0; i < safeIdx; i += 1) {
        if (r < items[i]!.sets.length && !items[i]!.sets[r]!.completed) return i;
      }
    }
    return safeIdx;
  }

  if (items[safeIdx]!.sets.some((s) => !s.completed)) return safeIdx;
  const firstPending = items.findIndex((it) => it.sets.some((s) => !s.completed));
  return firstPending >= 0 ? firstPending : safeIdx;
}

/**
 * Produces compact, scannable labels for a sequence of exercises in 'Rotando' mode.
 * When multiple exercises share the same leading word (e.g. "Flexiones ..."),
 * keeps the leading word on the first occurrence and surfaces the distinguishing word on siblings.
 */
export function shortenWorkoutExerciseNames(names: readonly string[], maxLen = 12): string[] {
  const firstWords = names.map((n) => n.trim().split(/\s+/)[0]?.toLowerCase() ?? "");
  const counts = new Map<string, number>();
  for (const w of firstWords) if (w) counts.set(w, (counts.get(w) ?? 0) + 1);

  const seenShared = new Set<string>();
  return names.map((raw, idx) => {
    const clean = raw.trim() || "Ejercicio";
    const words = clean.split(/\s+/);
    const lead = firstWords[idx] ?? "";
    let candidate = words[0]!;
    if (lead && (counts.get(lead) ?? 0) > 1 && words.length > 1) {
      if (!seenShared.has(lead)) {
        seenShared.add(lead);
        candidate = words[0]!;
      } else {
        const nextWord = words[1]!;
        candidate = nextWord.charAt(0).toUpperCase() + nextWord.slice(1);
      }
    } else if (clean.length <= maxLen) {
      candidate = clean;
    }
    return candidate.length > maxLen ? `${candidate.slice(0, maxLen - 1).trimEnd()}…` : candidate;
  });
}

/**
 * Computes the single primary thumb-button label so the user always knows
 * exactly what will happen on tap in both 'Uno a uno' and 'Rotando'.
 */
export function resolvePrimaryWorkoutActionLabel(params: {
  items: readonly FlowExerciseItem[];
  focusIdx: number;
  executionStyle: WorkoutExecutionStyle;
  exerciseNames: readonly string[];
  roundState: WorkoutRoundSummary;
}): { label: string; isCompleteAction: boolean } {
  const { items, focusIdx, executionStyle, exerciseNames, roundState } = params;
  const current = items[focusIdx];
  if (!current) return { label: "Terminar entreno", isCompleteAction: false };

  const currentPendingCount = current.sets.filter((s) => !s.completed).length;
  const totalPendingCount = items.reduce(
    (sum, it) => sum + it.sets.filter((s) => !s.completed).length,
    0,
  );

  if (currentPendingCount === 0) {
    const anyOtherPending = totalPendingCount > 0;
    return {
      label: roundState.allFinished || !anyOtherPending ? "Terminar" : "Siguiente",
      isCompleteAction: false,
    };
  }

  if (totalPendingCount === 1) {
    return { label: "Última serie", isCompleteAction: true };
  }

  if (executionStyle === "circuit" && items.length > 1) {
    const simulated = items.map((it, i) =>
      i !== focusIdx
        ? it
        : {
            sets: it.sets.map((s, si) => (si === roundState.activeSetIdx ? { ...s, completed: true } : s)),
          },
    );
    const decision = resolveCircuitPostSetAdvance(simulated, focusIdx, roundState.activeSetIdx);
    if (decision.action === "finished_all") {
      return { label: "Última serie", isCompleteAction: true };
    }
    if (decision.action === "rest") {
      return { label: `Cerrar vuelta ${roundState.currentNumber}`, isCompleteAction: true };
    }
    const shortNames = shortenWorkoutExerciseNames(exerciseNames);
    const nextShort = shortNames[decision.targetIdx] ?? "siguiente";
    return { label: `Sigue: ${nextShort}`, isCompleteAction: true };
  }

  if (currentPendingCount === 1 && totalPendingCount > 1) {
    return { label: "Listo, siguiente", isCompleteAction: true };
  }

  return { label: "Serie hecha", isCompleteAction: true };
}

/**
 * Synchronizes targetSets across all exercises in a routine when adjusting Vueltas (1..20),
 * preserving reps, rest, tempo, notes, and superset groups.
 */
export function syncRoutineRounds<T extends { targetSets: number }>(
  exercises: readonly T[],
  nextRounds: number,
): T[] {
  const clamped = Math.max(1, Math.min(20, Math.round(nextRounds)));
  return exercises.map((ex) => ({ ...ex, targetSets: clamped }));
}
