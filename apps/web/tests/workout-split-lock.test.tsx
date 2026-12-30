import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { computeWorkoutRoundState } from '@laifos/core';

vi.mock('../src/features/updates/UpdateNotice', () => ({ UpdateNotice: () => null }));
vi.mock('../src/features/vault/screens/NativeDownloadModal', () => ({ NativeAccess: () => null }));

import {
  ACTIVE_WORKOUT_STORAGE_KEY,
  SCRATCHPAD_TTL_MS,
  clearActiveWorkoutScratchpad,
  readActiveWorkoutScratchpad,
  scratchpadToWorkoutSession,
  writeActiveWorkoutScratchpad,
  type ActiveWorkoutScratchpad,
} from '../src/features/training/activeWorkoutScratchpad';
import { LockedWorkoutShell } from '../src/features/training/LockedWorkoutShell';
import { WorkoutProgressStrip } from '../src/features/training/WorkoutProgressStrip';
import { UnlockScreen } from '../src/features/vault/screens/UnlockScreen';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => map.clear(),
    key: (i: number) => [...map.keys()][i] ?? null,
    get length() {
      return map.size;
    },
  };
}

function sampleDraft(overrides: Partial<ActiveWorkoutScratchpad> = {}): ActiveWorkoutScratchpad {
  const now = Date.now();
  return {
    v: 1,
    status: 'active',
    templateId: 'tpl-1',
    templateName: 'Circuito Full',
    executionStyle: 'circuit',
    warmedUp: true,
    startedAt: new Date(now - 600_000).toISOString(),
    focusIdx: 1,
    restEndAtMs: now + 45_000,
    restTotalSec: 60,
    restHint: 'Vuelta 2 — Dominadas',
    items: [
      {
        exerciseId: 'ex-1',
        name: 'Dominadas',
        mode: 'reps',
        targetSets: 4,
        targetRepsOrSec: 6,
        restSeconds: 60,
        sets: [
          { repsOrSec: 6, completed: true },
          { repsOrSec: 6, completed: false },
          { repsOrSec: 6, completed: false },
          { repsOrSec: 6, completed: false },
        ],
      },
      {
        exerciseId: 'ex-2',
        name: 'Fondos',
        mode: 'reps',
        targetSets: 4,
        targetRepsOrSec: 10,
        restSeconds: 60,
        sets: [
          { repsOrSec: 10, completed: true },
          { repsOrSec: 10, completed: false },
          { repsOrSec: 10, completed: false },
          { repsOrSec: 10, completed: false },
        ],
      },
      {
        exerciseId: 'ex-3',
        name: 'Sentadillas',
        mode: 'reps',
        targetSets: 4,
        targetRepsOrSec: 15,
        restSeconds: 60,
        sets: [
          { repsOrSec: 15, completed: true },
          { repsOrSec: 15, completed: false },
          { repsOrSec: 15, completed: false },
          { repsOrSec: 15, completed: false },
        ],
      },
    ],
    updatedAt: now,
    ...overrides,
  };
}

describe('Active workout scratchpad & E2EE Split-Lock', () => {
  it('persists only minimal non-sensitive fields, expires after 6h, and converts pending_save to WorkoutSession', () => {
    const storage = createMemoryStorage();
    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: storage,
        dispatchEvent: () => true,
      },
    });

    try {
      const draft = sampleDraft();
      // Inject forbidden private fields via cast to verify sanitizer strips them
      const tainted = {
        ...draft,
        items: draft.items.map((it) => ({
          ...it,
          loadNote: 'secret weight',
          exerciseNote: 'private personal note',
        })),
      } as unknown as ActiveWorkoutScratchpad;

      writeActiveWorkoutScratchpad(tainted);
      const raw = storage.getItem(ACTIVE_WORKOUT_STORAGE_KEY)!;
      expect(raw).not.toContain('private personal note');
      expect(raw).not.toContain('secret weight');

      const restored = readActiveWorkoutScratchpad(draft.updatedAt + 1000);
      expect(restored?.templateName).toBe('Circuito Full');
      expect(restored?.executionStyle).toBe('circuit');
      expect(restored?.restEndAtMs).toBe(draft.restEndAtMs);

      writeActiveWorkoutScratchpad({ ...draft, restEndAtMs: null, restPausedLeftMs: 32100 });
      const paused = readActiveWorkoutScratchpad(draft.updatedAt + 60000);
      expect(paused?.restPausedLeftMs).toBe(32100);
      expect(paused?.focusIdx).toBe(draft.focusIdx);

      // Expired after 6 hours -> automatically cleared
      const expired = readActiveWorkoutScratchpad(draft.updatedAt + SCRATCHPAD_TTL_MS + 1000);
      expect(expired).toBeNull();
      expect(storage.getItem(ACTIVE_WORKOUT_STORAGE_KEY)).toBeNull();

      // Convert pending_save draft to encrypted-ready WorkoutSession
      const pending = sampleDraft({ status: 'pending_save', finishedAt: '2026-12-25T20:45:00.000Z' });
      const session = scratchpadToWorkoutSession(pending);
      expect(session.templateId).toBe('tpl-1');
      expect(session.templateName).toBe('Circuito Full');
      expect(session.warmedUp).toBe(true);
      expect(session.entries).toHaveLength(3);
      expect(session.entries[0]!.sets[0]!.completed).toBe(true);

      writeActiveWorkoutScratchpad(pending);
      clearActiveWorkoutScratchpad();
      expect(storage.getItem(ACTIVE_WORKOUT_STORAGE_KEY)).toBeNull();
    } finally {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    }
  });

  it('renders WorkoutProgressStrip cleanly for Rotando with Vuelta counter, dots, sequence, and zero -1/+1 clutter', () => {
    const draft = sampleDraft();
    const roundState = computeWorkoutRoundState(draft.items, 1, 'circuit');
    const html = renderToStaticMarkup(
      <WorkoutProgressStrip
        roundState={roundState}
        exerciseNames={['Dominadas', 'Fondos', 'Sentadillas']}
        focusIdx={1}
        doneInCurrentRound={[false, false, false]}
      />,
    );
    expect(html).toContain('Vuelta');
    expect(html).toContain('de 4');
    expect(html).toContain('Dominadas');
    expect(html).toContain('Fondos');
    expect(html).toContain('Sentadillas');
    expect(html).not.toContain('Restar vuelta');
    expect(html).not.toContain('Sumar vuelta');
  });

  it('renders LockedWorkoutShell with Bóveda bloqueada badge and zero private notes or navigation chrome', () => {
    const draft = sampleDraft();
    const html = renderToStaticMarkup(
      <LockedWorkoutShell
        scratchpad={draft}
        onExitToUnlock={() => {}}
        onFinishedPendingSave={() => {}}
      />,
    );
    expect(html).toContain('Bóveda bloqueada');
    expect(html).toContain('Fondos');
    expect(html).toContain('Descansa. Te avisamos al llegar a 00:00. Sigue Fondos.');
    expect(html).not.toContain('+ Nota');
    expect(html).not.toContain('Navegación principal');
    expect(html).not.toContain('Navegación móvil');
    expect(html).not.toContain('Ajustes');
  });

  it('renders UnlockScreen with a private workout reminder when pendingWorkoutName is set', () => {
    const html = renderToStaticMarkup(
      <UnlockScreen
        onUnlock={async () => {}}
        onEnterSealed={() => {}}
        onOpenRestore={() => {}}
        pendingWorkoutName="Circuito Full"
      />,
    );
    expect(html).not.toContain('Circuito Full');
    expect(html).toContain('Desbloquea para guardar tu entreno cifrado');
  });
});
