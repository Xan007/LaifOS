// @vitest-environment jsdom
import { webcrypto } from 'node:crypto';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { defaultPresetForMode } from '@laifos/core';
import { openActivity, forgetActivity } from '../src/lib/recentActivity';
import { ActiveWorkoutView } from '../src/features/training/ActiveWorkoutView';
import { scratchpadToWorkoutTemplate, type ActiveWorkoutScratchpad } from '../src/features/training/activeWorkoutScratchpad';
import { WorkoutTimerView } from '../src/features/training/WorkoutTimerView';
import { TrainingResumeList } from '../src/features/training/TrainingResumeList';
import { listDrafts, restoreTimer } from '../src/features/training/trainingDrafts';

vi.mock('../src/features/training/hooks/useSmartWakeLock', () => ({ useSmartWakeLock: () => {} }));
vi.mock('../src/features/training/WorkoutVoicePopover', () => ({ WorkoutVoicePopover: () => null }));
let root: Root;
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('crypto', webcrypto);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  root = createRoot(document.body.appendChild(document.createElement('div')));
  localStorage.setItem('laifos.training.audio', 'muted');
});
afterEach(async () => {
  await act(async () => root.unmount());
  document.body.replaceChildren();
  forgetActivity();
  vi.unstubAllGlobals();
  localStorage.clear();
});

it('parks the exact phase on back, reopens it paused after unlock, then clears it on finish', async () => {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const signal = new AbortController().signal;
  await openActivity(key, 'test', signal);
  const exit = vi.fn();
  const finish = vi.fn();
  const resume = vi.fn();
  const config = defaultPresetForMode('intervals');
  await act(async () => root.render(<WorkoutTimerView config={config} title="Intervalos" onExit={exit} onFinish={finish} />));
  await act(async () => document.querySelector<HTMLButtonElement>('button[aria-label="Siguiente"]')!.click());
  await act(async () => Array.from(document.querySelectorAll('button')).find(el => el.textContent?.includes('Pausar y salir'))!.click());
  expect(exit).toHaveBeenCalledOnce();
  expect(finish).not.toHaveBeenCalled();
  await act(async () => root.render(null));
  forgetActivity();
  await openActivity(key, 'test', signal);
  const draft = listDrafts()[0]!;
  if (!('clock' in draft)) throw Error('Missing timer');
  expect(draft.clock).toMatchObject({ status: 'paused', phaseIndex: 1 });
  await act(async () => root.render(<TrainingResumeList workout={vi.fn()} timer={resume} confirm={vi.fn()} />));
  await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Retomar Intervalos"]')!.click());
  expect(resume).toHaveBeenCalledWith(restoreTimer(draft));
  await act(async () => root.render(<WorkoutTimerView {...restoreTimer(draft)} onExit={exit} onFinish={finish} />));
  expect(document.querySelector('[aria-label="Reanudar"]')).toBeTruthy();
  await act(async () => Array.from(document.querySelectorAll('button')).find(el => el.textContent === 'Terminar y guardar')!.click());
  expect(finish).toHaveBeenCalledOnce();
  expect(listDrafts()).toEqual([]);
});

it('keeps a paused exercise and a private note even before the first completed set', async () => {
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const signal = new AbortController().signal;
  await openActivity(key, 'test', signal);
  const draft: ActiveWorkoutScratchpad = {
    v: 1, status: 'active', startedAt: new Date().toISOString(), updatedAt: Date.now(), templateName: 'Movimientos',
    executionStyle: 'sets', warmedUp: true, focusIdx: 0, restEndAtMs: null, restHint: null, restTotalSec: 30,
    hold: { phase: 'hold', durationSec: 45, pausedRemainingMs: 17200 },
    items: [{ exerciseId: 'a', name: 'Plancha', mode: 'hold', targetSets: 1, targetRepsOrSec: 45, restSeconds: 30,
      exerciseNote: 'Private note', sets: [{ repsOrSec: 45, completed: false }] }],
  };
  const exit = vi.fn();
  const finish = vi.fn();
  await act(async () => root.render(<ActiveWorkoutView template={scratchpadToWorkoutTemplate(draft)}
    initialScratchpad={draft} warmedUp exercises={[]} sessions={[]} onCancel={exit} onComplete={finish} />));
  expect(JSON.stringify(localStorage)).not.toContain('Private note');
  await act(async () => Array.from(document.querySelectorAll('button')).find(el => el.textContent?.includes('Pausar y salir'))!.click());
  expect(exit).toHaveBeenCalledOnce();
  expect(finish).not.toHaveBeenCalled();
  await act(async () => root.render(null));
  forgetActivity();
  await openActivity(key, 'test', signal);
  expect(listDrafts()).toHaveLength(1);
  expect(listDrafts()[0]).toMatchObject({
    startedAt: draft.startedAt, hold: draft.hold, items: [{ exerciseNote: 'Private note', sets: [{ completed: false }] }],
  });
});
