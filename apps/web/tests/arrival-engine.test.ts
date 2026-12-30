// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { EntityProfile } from '@laifos/entities';
import { DEFAULT_USER_SETTINGS, userSettingsSchema } from '@laifos/core';
import {
  buildArrivalScene, directArrival, arrivalPrompt, parseArrivalChoice,
  parseArrivalAiResponse,
  shuffleArrivalScene,
} from '../src/features/today/arrival/arrivalEngine';
import {
  eligibleHosts,
  getDaySlot,
  markArrivalSeen,
  pickNextHost,
  shouldShowArrival,
} from '../src/features/today/arrival/arrivalStorage';
import type { ArrivalSignals } from '../src/features/today/arrival/types';

function makeEntity(
  id: string,
  name: string,
  overrides: Partial<EntityProfile> = {},
): EntityProfile {
  const now = '2026-01-01T10:00:00.000Z';
  return {
    id,
    name,
    active: true,
    movementMode: 'wander',
    scale: 'md',
    autonomyLevel: 'balanced',
    respectDespejar: true,
    clips: {
      idle: {
        state: 'idle',
        fps: 6,
        loop: true,
        frameCount: 4,
        frameWidth: 128,
        frameHeight: 128,
        spriteBlobId: `${id}-idle`,
      },
      wave: {
        state: 'wave',
        fps: 6,
        loop: false,
        frameCount: 4,
        frameWidth: 128,
        frameHeight: 128,
        spriteBlobId: `${id}-wave`,
      },
      comfort: {
        state: 'comfort',
        fps: 6,
        loop: true,
        frameCount: 4,
        frameWidth: 128,
        frameHeight: 128,
        spriteBlobId: `${id}-comfort`,
      },
    },
    dialogues: [{ trigger: 'app:unlocked', lines: [`Hola desde ${name}.`] }],
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

function makeSignals(overrides: Partial<ArrivalSignals> = {}): ArrivalSignals {
  return {
    now: new Date('2026-12-28T09:30:00'),
    entities: [],
    hasJournalToday: false,
    pendingCount: 0,
    canRaffle: false,
    hasHabits: false,
    hasPlans: false,
    hasTrainingRoutines: false,
    ...overrides,
  };
}

describe('arrival storage and frequency', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('distinguishes morning and evening slots around 14:00', () => {
    expect(getDaySlot(new Date('2026-12-28T08:00:00'))).toBe('morning');
    expect(getDaySlot(new Date('2026-12-28T13:59:00'))).toBe('morning');
    expect(getDaySlot(new Date('2026-12-28T14:00:00'))).toBe('evening');
    expect(getDaySlot(new Date('2026-12-28T23:30:00'))).toBe('evening');
  });

  it('gates display cleanly for slot, daily, and manual frequencies', () => {
    const morning = new Date('2026-12-28T09:00:00');
    const evening = new Date('2026-12-28T18:00:00');
    const nextDay = new Date('2026-12-29T09:00:00');

    expect(shouldShowArrival('manual', morning)).toBe(false);
    expect(shouldShowArrival('slot', morning)).toBe(true);
    expect(shouldShowArrival('daily', morning)).toBe(true);

    markArrivalSeen(morning);
    expect(shouldShowArrival('slot', morning)).toBe(false);
    expect(shouldShowArrival('slot', evening)).toBe(true);
    expect(shouldShowArrival('daily', evening)).toBe(false);
    expect(shouldShowArrival('daily', nextDay)).toBe(true);
  });
});

describe('entity cast rotation', () => {
  it('filters out deleted, sleeping, and currently hidden entities while keeping gallery entities eligible', () => {
    const now = Date.parse('2026-12-28T12:00:00Z');
    const entities = [
      makeEntity('e1', 'Mote', { active: true }),
      makeEntity('e2', 'Nube', { active: false }),
      makeEntity('e3', 'Dormida', { sleeping: true }),
      makeEntity('e4', 'Borrada', { deletedAt: '2026-12-27T10:00:00.000Z' }),
      makeEntity('e5', 'Oculta', { hiddenUntil: '2026-12-29T00:00:00.000Z' }),
    ];

    const pool = eligibleHosts(entities, now);
    expect(pool.map((e) => e.id)).toEqual(['e1', 'e2']);
  });

  it('never repeats the current entity across a large cast', () => {
    const cast = Array.from({ length: 10 }, (_, idx) =>
      makeEntity(`ent-${idx}`, `Entidad ${idx}`, { active: idx < 2 }),
    );
    const seen: string[] = [];
    let current = pickNextHost(cast, undefined, 1_700_000_000_000, seen);
    expect(current).not.toBeNull();

    for (let step = 1; step <= 8; step++) {
      seen.unshift(current!.id);
      const next = pickNextHost(cast, current!.id, 1_700_000_000_000 + step * 5000, seen);
      expect(next).not.toBeNull();
      expect(next!.id).not.toBe(current!.id);
      current = next;
    }
    expect(new Set(seen).size).toBeGreaterThanOrEqual(5);
  });
});

describe('arrival scene builder', () => {
  it('offers welcoming spark doors when the vault is empty', () => {
    const scene = buildArrivalScene(makeSignals());
    expect(scene.lens).toBe('spark');
    expect(scene.doors).toHaveLength(3);
    expect(scene.doors.map((d) => d.id)).toEqual(['write-today', 'focus-tasks', 'draw-entity']);
  });

  it('switches to comfort clip and gentle care doors on heavy days', () => {
    const host = makeEntity('e1', 'Luma');
    const scene = buildArrivalScene(
      makeSignals({
        entities: [host],
        hasHabits: true,
        pendingHabit: { id: 'h1', label: 'Tomar agua', minimalDefinition: 'Un vaso' },
      }),
      { lens: 'heavy', host },
    );

    expect(scene.mood).toBe('heavy');
    expect(scene.clip).toBe('comfort');
    expect(scene.doors.map((d) => d.id)).toEqual(['gentle-step', 'write-today']);
    expect(scene.doors[0]?.label).toBe('Despejar');
  });

  it('keeps the check-in stable and shows the real focus duration', () => {
    for (const signals of [makeSignals(), makeSignals({ hasPlans: true })]) {
      const scene = buildArrivalScene(signals, { lens: 'pulse' });
      expect(scene.doors.map(d => d.id)).toEqual(['enter-heavy', 'enter-calm', 'enter-focus']);
      expect(scene.line).toBe('¿Cómo te sientes hoy?');
    }
    const focus = buildArrivalScene(makeSignals({
      nearbyTask: { id: 'task', text: 'Leer', minutes: 15 },
    }), { submode: 'focus' });
    expect(focus.doors[0]).toMatchObject({ label: 'Empezar 15 min', minutes: 15 });
  });

  it('keeps timers and task raffles out of the calm path', () => {
    const calm = buildArrivalScene(makeSignals({
      canRaffle: true,
      nearbyTask: { id: 'task', text: 'Leer' },
    }), { submode: 'calm' });
    expect(calm.doors.map(d => d.id)).toEqual(['write-today', 'forge-thought', 'draw-entity']);
  });

  it('rotates both lens and host when shuffling', () => {
    const cast = [makeEntity('a', 'Brisa'), makeEntity('b', 'Tinta'), makeEntity('c', 'Nube')];
    const signals = makeSignals({
      entities: cast,
      hasPlans: true,
      duePlan: { id: 'p1', title: 'Estudio', nextStep: 'Leer capítulo 1' },
      suggestedThought: { id: 't1', headline: 'Ideas para el taller' },
    });

    const first = buildArrivalScene(signals, { lens: 'pulse', host: cast[0] });
    const second = shuffleArrivalScene(signals, first, 1, [cast[0].id]);
    const third = shuffleArrivalScene(signals, second, 2, [second.host!.id, cast[0].id]);

    expect(second.lens).not.toBe(first.lens);
    expect(second.host?.id).not.toBe(first.host?.id);
    expect(third.lens).not.toBe(second.lens);
    expect(third.doors).toHaveLength(3);
  });

  it('validates and sanitizes optional AI arrival JSON strictly', () => {
    const parsed = parseArrivalAiResponse(
      '```json\n{"line":"  «¿Probamos algo tranquilo hoy? ✨»  ","labels":{"write-today":"Escribir dos líneas","hallucinated":"Borrar todo"}}\n```',
      ['write-today', 'focus-tasks', 'draw-entity'],
    );
    expect(parsed).toEqual({
      line: '¿Probamos algo tranquilo hoy?',
      labels: { 'write-today': 'Escribir dos líneas' },
    });
    expect(parseArrivalAiResponse('not json at all', ['write-today'])).toBeNull();
  });

  it('keeps userSettingsSchema backward-compatible with and without arrival preferences', () => {
    expect(userSettingsSchema.parse(DEFAULT_USER_SETTINGS).arrival).toBeUndefined();
    const withArrival = userSettingsSchema.parse({
      ...DEFAULT_USER_SETTINGS,
      arrival: { frequency: 'daily', aiEnrich: true },
    });
    expect(withArrival.arrival).toEqual({ frequency: 'daily', aiEnrich: true });
  });
});

describe('direct arrival', () => {
  for (const written of [false, true]) {
    for (const task of [false, true]) {
      for (const habit of [false, true]) {
        it(`offers one-tap actions for journal=${written}, task=${task}, habit=${habit}`, () => {
          const scene = directArrival(makeSignals({
            hasJournalToday: written,
            nearbyTask: task ? { id: 'private-task', text: 'private title', minutes: 15 } : undefined,
            pendingHabit: habit ? { id: 'private-habit', label: 'private habit' } : undefined,
          }), null);
          expect(scene.host).toBeNull();
          expect(scene.doors.map(d => d.id)).toEqual(['write-today', task ? 'start-block' : 'focus-tasks', 'gentle-step']);
          expect(scene.doors[0].label).toBe(written ? 'Seguir escribiendo' : 'Escribir en el diario');
          expect(scene.doors[2].targetId).toBe(habit ? 'private-habit' : undefined);
          const prompt = arrivalPrompt(scene.doors, 'poca energía');
          expect(prompt).toContain('poca energía');
          expect(prompt).not.toContain('private');
        });
      }
    }
  }

  it('parses AI choice numbers resiliently while rejecting ambiguous or out-of-range replies', () => {
    expect(parseArrivalChoice('1', 3)).toBe(0);
    expect(parseArrivalChoice('  2. ', 3)).toBe(1);
    expect(parseArrivalChoice('Opción 3', 3)).toBe(2);
    expect(parseArrivalChoice('**2**) te conviene avanzar', 3)).toBe(1);
    expect(parseArrivalChoice('Te sugiero la 1 (1)', 3)).toBe(0);
    expect(parseArrivalChoice('1 o 2', 3)).toBeNull();
    expect(parseArrivalChoice('4', 3)).toBeNull();
    expect(parseArrivalChoice('0', 3)).toBeNull();
    expect(parseArrivalChoice('escribir en el diario', 3)).toBeNull();
    expect(parseArrivalChoice('', 3)).toBeNull();
  });

  it('never invents a default entity when the user has not created any', () => {
    expect(pickNextHost([])).toBeNull();
    const scene = directArrival(makeSignals({ entities: [] }), pickNextHost([]));
    expect(scene.host).toBeNull();
  });
});
