import { describe, expect, it } from 'vitest';
import {
  buildLocalFallbackStart,
  formatCountdown,
  pickDefaultStartStep,
} from '../src/features/habits/startBridge';

describe('startBridge helpers', () => {
  it('prioritizes active experiment > minimalDefinition > fallback', () => {
    expect(
      pickDefaultStartStep({
        minimalDefinition: 'Leer 1 página',
        roots: [
          {
            id: 'r1',
            kind: 'experiment',
            text: 'Dejar el libro abierto en el escritorio',
            status: 'active',
            createdAt: '2026-12-01T10:00:00.000Z',
          },
        ],
      }),
    ).toEqual({
      text: 'Dejar el libro abierto en el escritorio',
      source: 'experiment',
    });

    expect(
      pickDefaultStartStep({
        minimalDefinition: 'Leer 1 página',
        roots: [
          {
            id: 'r1',
            kind: 'experiment',
            text: 'Ya no activo',
            status: 'working',
            createdAt: '2026-12-01T10:00:00.000Z',
          },
        ],
      }),
    ).toEqual({
      text: 'Leer 1 página',
      source: 'minimal',
    });

    expect(pickDefaultStartStep({ minimalDefinition: '   ', roots: [] })).toEqual({
      text: 'Solo 3 minutos para romper el hielo',
      source: 'fallback',
    });
  });

  it('builds local fallback using working root first, then gentle 2-minute step', () => {
    const withWorked = buildLocalFallbackStart({
      whyWant: ['Dormir mejor'],
      roots: [
        {
          id: 'w1',
          kind: 'experiment',
          text: 'Llenar el termo antes de sentarme',
          status: 'working',
          createdAt: '2026-12-01T10:00:00.000Z',
        },
      ],
    });
    expect(withWorked.microStep).toBe('Llenar el termo antes de sentarme');
    expect(withWorked.durationMinutes).toBe(3);
    expect(withWorked.anchorLine).toBe('Dormir mejor');

    const empty = buildLocalFallbackStart({});
    expect(empty.microStep).toBe('Solo prepárate y haz 2 minutos sin exigirte');
    expect(empty.durationMinutes).toBe(2);
  });

  it('formats countdown as MM:SS', () => {
    expect(formatCountdown(180)).toBe('03:00');
    expect(formatCountdown(65)).toBe('01:05');
    expect(formatCountdown(-4)).toBe('00:00');
  });
});
