import { describe, expect, it } from "vitest";
import {
  adjustWorkoutCount,
  computeWorkoutRoundState,
  resolveCircuitPostSetAdvance,
  resolveFocusAfterStyleSwitch,
  resolvePrimaryWorkoutActionLabel,
  shortenWorkoutExerciseNames,
  syncRoutineRounds,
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

  it("switches smoothly between Uno a uno and Rotando mid-session preserving completed sets", () => {
    const items = makeItems(3);
    // Completed 2 sets of exercise 0 in Uno a uno
    items[0]!.sets[0]!.completed = true;
    items[0]!.sets[1]!.completed = true;

    // Switching to Rotando lands on exercise 1 (earliest pending set in round 1) without losing sets
    const nextCircuitFocus = resolveFocusAfterStyleSwitch(items, 0, "circuit");
    expect(nextCircuitFocus).toBe(1);
    expect(items[0]!.sets[0]!.completed).toBe(true);
    expect(items[0]!.sets[1]!.completed).toBe(true);

    // Complete round 1 of exercises 1 and 2, then switch back to Uno a uno from exercise 2
    items[1]!.sets[0]!.completed = true;
    items[2]!.sets[0]!.completed = true;
    expect(resolveFocusAfterStyleSwitch(items, 2, "sets")).toBe(2);

    // If focused exercise is completely done, switching to Uno a uno jumps to first incomplete exercise
    items[2]!.sets[1]!.completed = true;
    items[2]!.sets[2]!.completed = true;
    expect(resolveFocusAfterStyleSwitch(items, 2, "sets")).toBe(0);
  });

  it("produces contextual primary CTA labels and concise Rotando names", () => {
    const names = [
      "Flexiones abiertas profundas",
      "Flexiones declinadas",
      "Flexiones diamante",
      "Fondos en banco",
    ];
    expect(shortenWorkoutExerciseNames(names)).toEqual([
      "Flexiones",
      "Declinadas",
      "Diamante",
      "Fondos",
    ]);

    const items = [
      { sets: [{ repsOrSec: 12, completed: false }, { repsOrSec: 12, completed: false }] },
      { sets: [{ repsOrSec: 10, completed: false }, { repsOrSec: 10, completed: false }] },
      { sets: [{ repsOrSec: 8, completed: false }, { repsOrSec: 8, completed: false }] },
      { sets: [{ repsOrSec: 10, completed: false }, { repsOrSec: 10, completed: false }] },
    ];

    // Uno a uno: set 1 of 2 -> "Serie hecha"
    let rs = computeWorkoutRoundState(items, 0, "sets");
    expect(resolvePrimaryWorkoutActionLabel({ items, focusIdx: 0, executionStyle: "sets", exerciseNames: names, roundState: rs })).toEqual({
      label: "Serie hecha",
      isCompleteAction: true,
    });

    // Uno a uno: final set of exercise 0 -> "Listo, siguiente"
    items[0]!.sets[0]!.completed = true;
    rs = computeWorkoutRoundState(items, 0, "sets");
    expect(resolvePrimaryWorkoutActionLabel({ items, focusIdx: 0, executionStyle: "sets", exerciseNames: names, roundState: rs })).toEqual({
      label: "Listo, siguiente",
      isCompleteAction: true,
    });

    // Rotando: exercise 1 -> "Sigue: Diamante"
    rs = computeWorkoutRoundState(items, 1, "circuit");
    expect(resolvePrimaryWorkoutActionLabel({ items, focusIdx: 1, executionStyle: "circuit", exerciseNames: names, roundState: rs })).toEqual({
      label: "Sigue: Diamante",
      isCompleteAction: true,
    });

    // Rotando: last exercise of round 1 -> "Cerrar vuelta 1"
    items[1]!.sets[0]!.completed = true;
    items[2]!.sets[0]!.completed = true;
    rs = computeWorkoutRoundState(items, 3, "circuit");
    expect(resolvePrimaryWorkoutActionLabel({ items, focusIdx: 3, executionStyle: "circuit", exerciseNames: names, roundState: rs })).toEqual({
      label: "Cerrar vuelta 1",
      isCompleteAction: true,
    });
  });

  it("syncRoutineRounds updates targetSets for all exercises while preserving reps, rest, and notes", () => {
    const base = [
      { exerciseId: "a", targetSets: 3, targetRepsOrSec: 12, restSeconds: 90, note: "Lento" },
      { exerciseId: "b", targetSets: 2, targetRepsOrSec: 8, restSeconds: 60, tempo: "2-1-2" },
    ];
    const synced = syncRoutineRounds(base, 4);
    expect(synced.map((e) => e.targetSets)).toEqual([4, 4]);
    expect(synced[0]!.targetRepsOrSec).toBe(12);
    expect(synced[0]!.note).toBe("Lento");
    expect(synced[1]!.tempo).toBe("2-1-2");
    expect(syncRoutineRounds(base, 0)[0]!.targetSets).toBe(1);
    expect(syncRoutineRounds(base, 99)[0]!.targetSets).toBe(20);
  });
});
