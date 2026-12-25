import { describe, expect, it } from "vitest";
import {
  adjustWorkoutCount,
  computeWorkoutRoundState,
  resolveCircuitPostSetAdvance,
} from "../src/index.ts";

function makeItems(rounds = 3) {
  return [
    { sets: Array.from({ length: rounds }, () => ({ repsOrSec: 8, completed: false })) },
    { sets: Array.from({ length: rounds }, () => ({ repsOrSec: 10, completed: false })) },
    { sets: Array.from({ length: rounds }, () => ({ repsOrSec: 12, completed: false })) },
  ];
}

describe("Rotando (circuit) workout flow engine", () => {
  it("tracks rounds, dots, and jumps exercise-by-exercise before starting between-round rest", () => {
    const items = makeItems(4);

    // Initially round 1 of 4
    let summary = computeWorkoutRoundState(items, 0, "circuit");
    expect(summary.currentNumber).toBe(1);
    expect(summary.totalCount).toBe(4);
    expect(summary.dots).toEqual(["current", "pending", "pending", "pending"]);

    // Finish ex 1 set 0 -> jumps to ex 2
    items[0]!.sets[0]!.completed = true;
    const step1 = resolveCircuitPostSetAdvance(items, 0, 0);
    expect(step1).toEqual({ action: "jump", targetIdx: 1, roundCompleted: false });

    // Finish ex 2 set 0 -> jumps to ex 3
    items[1]!.sets[0]!.completed = true;
    const step2 = resolveCircuitPostSetAdvance(items, 1, 0);
    expect(step2).toEqual({ action: "jump", targetIdx: 2, roundCompleted: false });

    // Finish ex 3 set 0 -> closes round 1, rests, and loops back to ex 1 for round 2
    items[2]!.sets[0]!.completed = true;
    const step3 = resolveCircuitPostSetAdvance(items, 2, 0);
    expect(step3).toEqual({
      action: "rest",
      targetIdx: 0,
      nextExerciseIdx: 0,
      nextRoundNumber: 2,
      roundCompleted: true,
    });

    summary = computeWorkoutRoundState(items, 0, "circuit");
    expect(summary.currentNumber).toBe(2);
    expect(summary.completedCount).toBe(1);
    expect(summary.dots).toEqual(["done", "current", "pending", "pending"]);
  });

  it("returns finished_all when the final set of the last round is completed", () => {
    const items = makeItems(2);
    for (const it of items) {
      for (const s of it.sets) s.completed = true;
    }
    const end = resolveCircuitPostSetAdvance(items, 2, 1);
    expect(end).toEqual({ action: "finished_all", targetIdx: 2, roundCompleted: true });
    expect(computeWorkoutRoundState(items, 2, "circuit").allFinished).toBe(true);
  });

  it("supports +1 / -1 quick correction for both circuit rounds and per-exercise sets", () => {
    const circuit = makeItems(3);
    const plusOne = adjustWorkoutCount(circuit, 0, "circuit", 1);
    expect(computeWorkoutRoundState(plusOne, 0, "circuit").completedCount).toBe(1);
    expect(computeWorkoutRoundState(plusOne, 0, "circuit").currentNumber).toBe(2);

    const minusOne = adjustWorkoutCount(plusOne, 0, "circuit", -1);
    expect(computeWorkoutRoundState(minusOne, 0, "circuit").completedCount).toBe(0);
    expect(computeWorkoutRoundState(minusOne, 0, "circuit").currentNumber).toBe(1);

    const setsMode = makeItems(3);
    const setPlus = adjustWorkoutCount(setsMode, 1, "sets", 1);
    expect(computeWorkoutRoundState(setPlus, 1, "sets").completedCount).toBe(1);
    expect(computeWorkoutRoundState(setPlus, 0, "sets").completedCount).toBe(0);

    const setMinus = adjustWorkoutCount(setPlus, 1, "sets", -1);
    expect(computeWorkoutRoundState(setMinus, 1, "sets").completedCount).toBe(0);
  });
});
