import { describe, expect, it } from "vitest";
import {
  createTimerState,
  defaultPresetForMode,
  estimateSetDurationSec,
  normalizeWorkoutVoicePrefs,
  parseTempoSeconds,
  resolveTimerSnapshot,
} from "../src/index.ts";

describe("workout-voice-cues (timer milestones)", () => {
  it("fires halfwayReached at >= 25s and stays silent at 24s", () => {
    const start = 1_000;
    const shortState = createTimerState(
      { ...defaultPresetForMode("intervals"), prepSeconds: 0, workSeconds: 24, restSeconds: 10, rounds: 2 },
      start,
      true,
    );
    expect(resolveTimerSnapshot(shortState, start + 12_100).snapshot.halfwayReached).toBe(false);

    const exactState = createTimerState(
      { ...defaultPresetForMode("intervals"), prepSeconds: 0, workSeconds: 25, restSeconds: 10, rounds: 2 },
      start,
      true,
    );
    expect(resolveTimerSnapshot(exactState, start + 12_600).snapshot.halfwayReached).toBe(true);
    // Does not stay stuck after 1.5s window
    expect(resolveTimerSnapshot(exactState, start + 14_000).snapshot.halfwayReached).toBe(false);
  });

  it("fires tenSecWarn only when phase duration >= 30s", () => {
    const start = 1_000;
    const shortState = createTimerState(
      { ...defaultPresetForMode("intervals"), prepSeconds: 0, workSeconds: 29, restSeconds: 10, rounds: 2 },
      start,
      true,
    );
    expect(resolveTimerSnapshot(shortState, start + 19_200).snapshot.tenSecWarn).toBe(false);

    const exactState = createTimerState(
      { ...defaultPresetForMode("intervals"), prepSeconds: 0, workSeconds: 30, restSeconds: 10, rounds: 2 },
      start,
      true,
    );
    expect(resolveTimerSnapshot(exactState, start + 20_200).snapshot.tenSecWarn).toBe(true);
  });

  it("distinguishes 5..1 (countdownTick5) and 3..1 (countdownTick)", () => {
    const start = 1_000;
    const state = createTimerState(
      { ...defaultPresetForMode("intervals"), prepSeconds: 0, workSeconds: 40, restSeconds: 10, rounds: 2 },
      start,
      true,
    );
    const at5 = resolveTimerSnapshot(state, start + 35_200).snapshot;
    expect(at5.countdownTick5).toBe(5);
    expect(at5.countdownTick).toBeNull();

    const at3 = resolveTimerSnapshot(state, start + 37_200).snapshot;
    expect(at3.countdownTick5).toBe(3);
    expect(at3.countdownTick).toBe(3);
  });

  it("estimates set duration from reps, secPerRep, tempo, and hold mode", () => {
    expect(estimateSetDurationSec(30, "hold", 4)).toBe(30);
    expect(estimateSetDurationSec(10, "reps", 4)).toBe(40);
    expect(estimateSetDurationSec(10, "reps", 3)).toBe(30);
    expect(estimateSetDurationSec(8, "reps", 4, "3-1-1-0")).toBe(40);
    expect(estimateSetDurationSec(1, "reps", 3)).toBe(10);
    expect(parseTempoSeconds("2-0-2-0")).toBe(4);
    expect(parseTempoSeconds("invalid")).toBeNull();
  });

  it("normalizes autoFlow and secPerRep preferences safely", () => {
    const defaults = normalizeWorkoutVoicePrefs({});
    expect(defaults.autoFlow).toBe(false);
    expect(defaults.secPerRep).toBe(4);

    const custom = normalizeWorkoutVoicePrefs({ autoFlow: true, secPerRep: 5 });
    expect(custom.autoFlow).toBe(true);
    expect(custom.secPerRep).toBe(5);

    const invalid = normalizeWorkoutVoicePrefs({ autoFlow: "yes", secPerRep: 99 });
    expect(invalid.autoFlow).toBe(false);
    expect(invalid.secPerRep).toBe(4);
  });
});
