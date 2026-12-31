import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WORKOUT_VOICE_PREFS, applyWorkoutCoachPreset, detectWorkoutCoachPreset, pickCheerIndex,
} from '../src/training/voice-preferences.ts';

describe('workout coach presets', () => {
  it('round-trips each preset', () => {
    for (const id of ['minimal', 'companion', 'coach'] as const) {
      expect(detectWorkoutCoachPreset(applyWorkoutCoachPreset(DEFAULT_WORKOUT_VOICE_PREFS, id))).toBe(id);
    }
  });
  it('reports custom prefs as undefined', () => {
    const p = applyWorkoutCoachPreset(DEFAULT_WORKOUT_VOICE_PREFS, 'coach');
    expect(detectWorkoutCoachPreset({ ...p, halfway: false, tenSecWarning: false })).toBeUndefined();
  });
});

describe('pickCheerIndex', () => {
  it('never repeats within half the pool', () => {
    const pool = ['a', 'b', 'c', 'd', 'e', 'f'];
    const recent: number[] = [];
    let prev = -1;
    for (let i = 0; i < 100; i += 1) {
      const idx = pickCheerIndex(pool, recent);
      expect(idx).not.toBe(prev);
      prev = idx;
    }
  });
  it('handles tiny and empty pools', () => {
    expect(pickCheerIndex([], [])).toBe(-1);
    expect(pickCheerIndex(['a'], [])).toBe(0);
    expect(pickCheerIndex(['a', 'a'], [])).toBe(0);
  });
});

