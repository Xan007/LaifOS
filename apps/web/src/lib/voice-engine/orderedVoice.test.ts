import { afterEach, expect, it, vi } from 'vitest';
import { createVoiceSchedule } from './orderedVoice';

afterEach(() => { vi.useRealTimers(); });

it('starts in order, learns a slow primary, and recovers after the primary wins', async () => {
  vi.useFakeTimers();
  const run = createVoiceSchedule(100);
  const parent = new AbortController();
  const calls: number[] = [];
  const cancelled: number[] = [];
  let fast = false;
  const attempt = async (id: number, signal: AbortSignal) => {
    calls.push(id);
    signal.addEventListener('abort', () => cancelled.push(id));
    if (id === 1 && !fast) await new Promise(resolve => setTimeout(resolve, 500));
    return true;
  };
  const first = run([1, 2, 3], parent.signal, attempt);
  await vi.advanceTimersByTimeAsync(99);
  expect(calls).toEqual([1]);
  await vi.advanceTimersByTimeAsync(1);
  expect(await first).toBe(2);
  expect(cancelled).toEqual([1]);
  fast = true;
  expect(await run([1, 2, 3], parent.signal, attempt)).toBe(1);
  expect(calls).toEqual([1, 2, 1, 2]);
  expect(await run([1, 2, 3], parent.signal, attempt)).toBe(1);
  expect(calls).toEqual([1, 2, 1, 2, 1]);
});

it('starts the third only after both are slow and ignores late results', async () => {
  vi.useFakeTimers();
  const run = createVoiceSchedule(50);
  const calls: number[] = [];
  const winners: number[] = [];
  const result = run([1, 2, 3], new AbortController().signal, async (id, _, claim) => {
    calls.push(id);
    if (id < 3) await new Promise(resolve => setTimeout(resolve, 200));
    if (claim()) winners.push(id);
    return true;
  });
  await vi.advanceTimersByTimeAsync(99);
  expect(calls).toEqual([1, 2]);
  await vi.advanceTimersByTimeAsync(300);
  expect(await result).toBe(3);
  expect(winners).toEqual([3]);
});

it('advances on failure immediately and cancels outstanding work on stop', async () => {
  vi.useFakeTimers();
  const run = createVoiceSchedule(50);
  const parent = new AbortController();
  const calls: number[] = [];
  const result = run([1, 2, 3], parent.signal, async id => {
    calls.push(id);
    if (id === 1) throw new Error('offline');
    return new Promise<boolean>(() => {});
  });
  await vi.advanceTimersByTimeAsync(0);
  parent.abort();
  await vi.advanceTimersByTimeAsync(100);
  expect(await result).toBeUndefined();
  expect(calls).toEqual([1, 2]);
});

it('releases the local fallback even when both requests ignore abort', async () => {
  vi.useFakeTimers();
  const run = createVoiceSchedule(50, 150);
  const signals: AbortSignal[] = [];
  const result = run([1, 2], new AbortController().signal, async (_, signal) => {
    signals.push(signal);
    return new Promise<boolean>(() => {});
  });
  await vi.advanceTimersByTimeAsync(150);
  expect(await result).toBeUndefined();
  expect(signals.map(signal => signal.aborted)).toEqual([true, true]);
});
