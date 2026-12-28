import { describe, expect, it } from 'vitest';
import { calisthenicsExerciseSchema } from '@laifos/core';
import { discoveryLibrary, forLibrary, matchesExercise } from '../src/features/training/discoveryCatalog';

describe('exercise discovery', () => {
  const examples = discoveryLibrary([]);

  it('provides valid distinct movements with a technique cue', () => {
    expect(new Set(examples.map((ex) => ex.id)).size).toBe(examples.length);
    expect(examples.length).toBeGreaterThanOrEqual(18);
    for (const exercise of examples) {
      expect(calisthenicsExerciseSchema.safeParse(exercise).success).toBe(true);
      expect(exercise.cue).toBeTruthy();
    }
  });

  it('matches accents, equipment, aliases and combined muscle searches', () => {
    expect(examples.filter((ex) => matchesExercise(ex, 'triceps sin equipo')).length).toBeGreaterThan(0);
    expect(examples.find((ex) => matchesExercise(ex, 'bird dog'))?.id).toBe('ex-bird-dog');
    expect(examples.find((ex) => matchesExercise(ex, 'remo bandas'))?.id).toBe('ex-band-row');
  });

  it('preserves existing entries and prevents dangling progression links', () => {
    const push = examples.find((ex) => ex.id === 'ex-pushup')!;
    const incline = examples.find((ex) => ex.id === 'ex-incline-pushup')!;
    const saved = [{ ...push, id: 'custom', name: push.name.toUpperCase() }, { ...incline, name: 'Edited' }];
    expect(discoveryLibrary(saved).some((ex) => [push.id, incline.id].includes(ex.id))).toBe(false);
    expect(forLibrary(push, []).easierId).toBeUndefined();
    expect(forLibrary(push, saved).easierId).toBe(incline.id);
  });
});
