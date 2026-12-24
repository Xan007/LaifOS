import { describe, expect, it } from 'vitest';
import {
  cookProgressKey,
  createTimer,
  detectStepMinutes,
  formatTimerMs,
  recipeStepSchema,
  remainingTimerMs,
  scaleIngredientLabel,
  stepIngredients,
  toggleTimer,
} from '../src/index.ts';

describe('shopping cook mode helpers', () => {
  it('detects explicit durationMinutes or parses durations from text', () => {
    expect(detectStepMinutes({ text: 'Cocinar 12 min', durationMinutes: 8 })).toBe(8);
    expect(detectStepMinutes({ text: 'Hierve la pasta durante 8 minutos' })).toBe(8);
    expect(detectStepMinutes({ text: 'Sofríe de 5-7 min a fuego medio' })).toBe(7);
    expect(detectStepMinutes({ text: 'Deja reposar 1 hora' })).toBe(60);
    expect(detectStepMinutes({ text: 'Sirve inmediatamente' })).toBeUndefined();
  });

  it('returns explicit step ingredients or matches legacy steps against group items', () => {
    const items = [
      { name: 'Mantequilla', quantity: 20, unit: 'g' as const, aisle: 'lacteos' as const },
      { name: 'Parmesano', quantity: 60, unit: 'g' as const, aisle: 'lacteos' as const },
    ];
    expect(
      stepIngredients({ text: 'Agrega todo', ingredients: ['20 g mantequilla'] }, items),
    ).toEqual(['20 g mantequilla']);
    expect(stepIngredients({ text: 'Derrite la mantequilla en sartén' }, items)).toEqual([
      '20 g Mantequilla',
    ]);
  });

  it('manages multiple timers with pause/resume and formatting', () => {
    const now = 1_000_000;
    const t1 = createTimer('t1', 'Pasta', 8, now);
    const t2 = createTimer('t2', 'Salsa', 3, now);
    expect(remainingTimerMs(t1, now + 60_000)).toBe(420_000);
    expect(formatTimerMs(remainingTimerMs(t2, now + 30_000))).toBe('02:30');

    const paused = toggleTimer(t1, now + 60_000);
    expect(paused.pausedRemainingMs).toBe(420_000);
    expect(remainingTimerMs(paused, now + 180_000)).toBe(420_000);

    const resumed = toggleTimer(paused, now + 180_000);
    expect(resumed.pausedRemainingMs).toBeUndefined();
    expect(remainingTimerMs(resumed, now + 240_000)).toBe(360_000);
  });

  it('validates extended recipeStepSchema and keeps backward compatibility', () => {
    expect(recipeStepSchema.parse({ id: 's1', text: 'Hierve agua' }).title).toBeUndefined();
    const rich = recipeStepSchema.parse({
      id: 's2',
      title: 'Sofreír ajo',
      text: 'Sofríe el ajo sin dorarlo.',
      ingredients: ['20 g mantequilla', '2 dientes de ajo'],
      visualCue: 'Huele a ajo y burbujea suave',
      durationMinutes: 2,
    });
    expect(rich.visualCue).toBe('Huele a ajo y burbujea suave');
    expect(scaleIngredientLabel(200, 'g', 'pasta', 1.5)).toBe('300 g pasta');
    expect(cookProgressKey('rec-1')).toBe('laifos:cook-progress:rec-1');
  });
});
