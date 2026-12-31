import { afterEach, expect, it, vi } from 'vitest';
import { createTimerState, defaultPresetForMode, pauseTimer } from '@laifos/core';
import { savedDrafts, restoreTimer, saveDraft, removeDraft, listDrafts } from '../features/training/trainingDrafts';
import { forgetActivity, openActivity, recent, remember } from './recentActivity';

function recoverTimer() {
  const timer = savedDrafts()[0];
  return timer && 'clock' in timer ? restoreTimer(timer) : null;
}

afterEach(() => {
  forgetActivity();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('restores encrypted checkpoints only for the right vault and expires navigation independently', async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: storage.get.bind(storage), setItem: storage.set.bind(storage), removeItem: storage.delete.bind(storage),
  });
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const signal = new AbortController().signal;
  await openActivity(key, 'a', signal);
  const config = defaultPresetForMode('intervals');
  const { timeline, config: _, ...clock } = pauseTimer(createTimerState(config, 0), 6500);
  expect(clock.phaseIndex).toBe(1);
  const preset = { title: 'Private activity', config };
  await remember('timer', { ...preset, clock, startedAt: new Date().toISOString() });
  await remember('preset', preset);
  await remember('routine', 'Private routine');
  expect([...storage.values()].join('')).not.toContain('Private');
  forgetActivity();
  expect(recoverTimer()).toBeNull();
  await openActivity(key, 'b', signal);
  expect(recent('routine')).toBeUndefined();
  await openActivity(key, 'a', signal);
  expect(recoverTimer()?.restored).toMatchObject({ ...clock, timeline, status: 'paused' });
  vi.useFakeTimers();
  vi.advanceTimersByTime(7 * 3600000);
  expect(recoverTimer()?.restored?.status).toBe('paused');
  expect(recent('routine')).toBe('Private routine');
  vi.advanceTimersByTime(48 * 3600000);
  expect(recent('routine')).toBeUndefined();
  expect(recent('preset')).toEqual(preset);
});

it('keeps multiple sessions after locking and discards only the chosen draft', async () => {
  const storage = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: storage.get.bind(storage), setItem: storage.set.bind(storage), removeItem: storage.delete.bind(storage),
  });
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  const signal = new AbortController().signal;
  await openActivity(key, 'a', signal);
  const { timeline, config, ...clock } = pauseTimer(createTimerState(defaultPresetForMode('stopwatch'), 0), 12345);
  const startedAt = new Date(0).toISOString();
  const later = new Date(10000).toISOString();
  void saveDraft({ title: 'Private clock', variant: 'timer', startedAt, config, clock });
  void saveDraft({
    v: 1, status: 'active', startedAt: later, updatedAt: 10000, templateName: 'Private routine',
    warmedUp: true, executionStyle: 'sets', focusIdx: 0, restEndAtMs: null, restHint: null, restTotalSec: 30,
    hold: { phase: 'hold', durationSec: 45, pausedRemainingMs: 12345 },
    items: [{ exerciseId: 'a', name: 'Private exercise', mode: 'hold', targetSets: 2, targetRepsOrSec: 45,
      restSeconds: 30, loadNote: 'Private note', sets: [{ repsOrSec: 45, completed: true }] }],
  });
  forgetActivity();
  await openActivity(key, 'b', signal);
  expect(listDrafts()).toEqual([]);
  await openActivity(key, 'a', signal);
  expect([...storage.values()].join('')).not.toContain('Private');
  expect(listDrafts()).toHaveLength(2);
  expect(listDrafts()[0]).toMatchObject({ hold: { pausedRemainingMs: 12345 }, items: [{ loadNote: 'Private note' }] });
  removeDraft(later);
  forgetActivity();
  await openActivity(key, 'a', signal);
  expect(listDrafts()).toHaveLength(1);
  expect(recoverTimer()?.restored).toMatchObject({ timeline, pausedRemainingMs: 12345 });
  removeDraft(startedAt);
  expect(listDrafts()).toEqual([]);
});
