import { describe, expect, it } from "vitest";
import {
  DEFAULT_VOICE_SETTINGS,
  DEFAULT_WORKOUT_VOICE_PREFS,
  workoutCueList, formatSpokenExerciseName,
  formatSpokenDuration, formatSpokenExerciseIntro, formatSpokenRestStart,
  createTimerState,
  defaultPresetForMode,
  normalizeWorkoutVoicePrefs,
  resolveSecondTick,
  resolveTimerSnapshot,
  voiceSettingsSchema,
} from "../src/index.ts";

describe("voiceSettingsSchema", () => {
  it("parses empty object with safe defaults", () => {
    const parsed = voiceSettingsSchema.parse({});
    expect(parsed).toEqual(DEFAULT_VOICE_SETTINGS);
    expect(parsed.fishModel).toBe("s3-pro-free");
    expect(parsed.geminiVoice).toBe("Kore");
    expect(parsed.geminiFallback).toBe(true);
  });

  it("rejects invalid provider", () => {
    expect(() => voiceSettingsSchema.parse({ provider: "elevenlabs" })).toThrow();
  });
});

describe("normalizeWorkoutVoicePrefs", () => {
  it("validates sound themes and keeps only recognized per-event choices", () => {
    const prefs = normalizeWorkoutVoicePrefs({
      soundTheme: "unknown", soundOverrides: { done: "bell", tick: "invalid", unknown: "wood" },
    });
    expect(prefs.soundTheme).toBe("beep");
    expect(prefs.soundOverrides).toEqual({ done: "bell" });
    expect(normalizeWorkoutVoicePrefs(prefs)).toEqual(prefs);
  });

  it("clamps volume and fills defaults safely", () => {
    const prefs = normalizeWorkoutVoicePrefs({ mode: "beeps", volume: 5, halfway: false });
    expect(prefs.mode).toBe("beeps");
    expect(prefs.volume).toBe(1);
    expect(prefs.halfway).toBe(false);
    expect(prefs.countdown).toBe(DEFAULT_WORKOUT_VOICE_PREFS.countdown);

    const low = normalizeWorkoutVoicePrefs({ volume: 0.05 });
    expect(low.volume).toBe(0.05);
  });
});

describe("timer-engine voice milestones", () => {
  it("emits countdownTick5, halfwayReached, and tenSecWarn on long work phase", () => {
    const cfg = { ...defaultPresetForMode("intervals"), prepSeconds: 0, workSeconds: 40, restSeconds: 20, rounds: 2 };
    const start = 1000;
    const state = createTimerState(cfg, start, true);

    const atHalf = resolveTimerSnapshot(state, start + 20_200).snapshot;
    expect(atHalf.halfwayReached).toBe(true);
    expect(atHalf.tenSecWarn).toBe(false);

    const atTen = resolveTimerSnapshot(state, start + 30_200).snapshot;
    expect(atTen.tenSecWarn).toBe(true);

    const atFive = resolveTimerSnapshot(state, start + 35_200).snapshot;
    expect(atFive.countdownTick5).toBe(5);
    expect(atFive.countdownTick).toBeNull();

    const atThree = resolveTimerSnapshot(state, start + 37_200).snapshot;
    expect(atThree.countdownTick5).toBe(3);
    expect(atThree.countdownTick).toBe(3);
  });

  it("does not emit halfwayReached on short work phases", () => {
    const cfg = { ...defaultPresetForMode("tabata"), prepSeconds: 0, workSeconds: 20, restSeconds: 10, rounds: 2 };
    const start = 1000;
    const state = createTimerState(cfg, start, true);
    const atHalf = resolveTimerSnapshot(state, start + 10_200).snapshot;
    expect(atHalf.halfwayReached).toBe(false);
    expect(atHalf.tenSecWarn).toBe(false);
  });
});

describe('spoken cues', () => {
  it.each([
    ['Flexiones declinadas (pies elevados)', 'Flexiones declinadas'],
    ['Retracción escapular en suelo (Y-W)', 'Retracción escapular'],
    ['Remo inclinado con maleta y palo. Palo en las asas', 'Remo inclinado'],
    ['Sigue: Ronda 2, Remo. Inclina el torso', 'Remo'],
    ['Plancha\nInstrucciones', 'Plancha'],
  ])('keeps only the short exercise name from %s', (raw, expected) => {
    expect(formatSpokenExerciseName(raw)).toBe(expected);
  });
  it('keeps the entire vocabulary short even with five ticks', () => {
    const lines = workoutCueList({ ...DEFAULT_WORKOUT_VOICE_PREFS, countdown: '5' });
    expect(lines).toHaveLength(15);
    expect(lines.every(line => line.split(' ').length <= 2)).toBe(true);
    expect(workoutCueList({ ...DEFAULT_WORKOUT_VOICE_PREFS, minimal: true })).toEqual(['Tres', 'Dos', 'Uno']);
  });

  it('triggers per-second watch tick with last30, last25pct, and progressive ramp', () => {
    const last30 = { tickMode: 'last30' as const, tickRamp: true, countdown: '3' as const };
    expect(resolveSecondTick(last30, 35, 60).play).toBe(false);
    expect(resolveSecondTick(last30, 30, 60).play).toBe(true);
    expect(resolveSecondTick(last30, 5, 60).intensity).toBeGreaterThan(resolveSecondTick(last30, 28, 60).intensity);
    expect(resolveSecondTick(last30, 3, 60).play).toBe(false); // countdown takes over

    const last25 = { tickMode: 'last25pct' as const, tickRamp: true, countdown: '3' as const };
    expect(resolveSecondTick(last25, 20, 60).play).toBe(false);
    expect(resolveSecondTick(last25, 15, 60).play).toBe(true);
  });

  it('formats natural Spanish durations, exercise intros, and rest announcements for eyes-free workouts', () => {
    expect(formatSpokenDuration(45)).toBe('45 segundos');
    expect(formatSpokenDuration(60)).toBe('un minuto');
    expect(formatSpokenDuration(90)).toBe('un minuto y medio');
    expect(formatSpokenDuration(120)).toBe('2 minutos');

    expect(formatSpokenExerciseIntro('Plancha (brazos rectos)', 45, 'hold')).toBe('Plancha, 45 segundos');
    expect(formatSpokenExerciseIntro('Flexiones declinadas (pies elevados)', 12, 'reps')).toBe('Flexiones declinadas, 12 repeticiones');
    expect(formatSpokenExerciseIntro('Preparación', 10, 'hold')).toBe('');

    expect(
      formatSpokenRestStart({ restSeconds: 60, nextName: 'Remo inclinado (maleta)', nextTarget: 12, nextMode: 'reps' }),
    ).toBe('Descansa un minuto. Siguiente: Remo inclinado, 12 repeticiones.');
    expect(
      formatSpokenRestStart({ restSeconds: 20, nextName: 'Sentadillas', nextTarget: 40, nextMode: 'hold', isLastSet: true }),
    ).toBe('Descansa 20 segundos. Última serie: Sentadillas, 40 segundos.');
    expect(
      formatSpokenRestStart({ restSeconds: 60, nextName: 'Sentadillas', includeName: false }),
    ).toBe('Descansa un minuto.');
  });
});
