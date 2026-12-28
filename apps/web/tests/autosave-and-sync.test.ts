import { describe, expect, it, vi } from 'vitest';
import { DebouncedEntitySaver } from '../src/hooks/useDebouncedEntitySave';
import { SyncScheduler } from '../src/features/sync/syncScheduler';
import { CloudRateLimitError } from '@laifos/core';

describe('DebouncedEntitySaver', () => {
  it('resumes persisting after a StrictMode effect replay', async () => {
    const saved: string[] = [];
    const saver = new DebouncedEntitySaver<string>({save: async (_, value) => { saved.push(value); }});
    saver.dispose();
    saver.schedule('entry', 'ignored', '1');
    saver.activate();
    saver.schedule('entry', 'reviewed', '2');
    await saver.flush();
    expect(saved).toEqual(['reviewed']);
    saver.dispose();
  });
  it('handles 25 rapid keystrokes on a new draft with 1 record and final text', async () => {
    vi.useFakeTimers();
    const saved = new Map<string, string>();
    let saveCalls = 0;

    let resolveFirst: (() => void) | null = null;
    const saver = new DebouncedEntitySaver<string>({
      debounceMs: 1000,
      maxWaitMs: 5000,
      save: async (id, text) => {
        saveCalls += 1;
        if (saveCalls === 1) {
          await new Promise<void>((resolve) => {
            resolveFirst = resolve;
          });
        }
        saved.set(id, text);
      },
    });

    const draftId = 'draft-1';
    for (let i = 1; i <= 15; i++) {
      saver.schedule(draftId, `v${i}`, `v${i}`);
    }
    vi.advanceTimersByTime(1000);
    expect(saveCalls).toBe(1);

    // 10 more keystrokes while first save is still in flight.
    for (let i = 16; i <= 25; i++) {
      saver.schedule(draftId, `v${i}`, `v${i}`);
    }
    resolveFirst?.();
    await vi.runAllTimersAsync();

    expect(saved.size).toBe(1);
    expect(saved.get(draftId)).toBe('v25');
    expect(saveCalls).toBe(2);
    vi.useRealTimers();
  });
});

describe('SyncScheduler', () => {
  it('respects quiet window and cooldown and never runs parallel syncs', async () => {
    vi.useFakeTimers();
    let now = 100_000;
    let calls = 0;
    let active = 0;
    let maxActive = 0;

    const scheduler = new SyncScheduler({
      quietWindowMs: 9_000,
      maxWaitMs: 60_000,
      cooldownMs: 25_000,
      now: () => now,
      runSync: async () => {
        calls += 1;
        active += 1;
        maxActive = Math.max(maxActive, active);
        active -= 1;
      },
    });

    for (let i = 0; i < 5; i++) {
      scheduler.notifyLocalChange();
      now += 2_000;
      vi.advanceTimersByTime(2_000);
    }
    expect(calls).toBe(0);

    // Finish quiet window (7s more since last change at +8s).
    now += 7_000;
    await vi.advanceTimersByTimeAsync(7_000);
    expect(calls).toBe(1);
    expect(maxActive).toBe(1);

    // Another change immediately after must respect 25s cooldown.
    scheduler.notifyLocalChange();
    now += 9_000;
    await vi.advanceTimersByTimeAsync(9_000);
    expect(calls).toBe(1);

    now += 16_000;
    await vi.advanceTimersByTimeAsync(16_000);
    expect(calls).toBe(2);
    scheduler.dispose();
    vi.useRealTimers();
  });

  it('pauses retries for Retry-After on CloudRateLimitError', async () => {
    vi.useFakeTimers();
    let now = 200_000;
    let calls = 0;
    const rateLimits: Array<number | null> = [];

    const scheduler = new SyncScheduler({
      quietWindowMs: 1_000,
      cooldownMs: 1_000,
      now: () => now,
      onRateLimitChange: (until) => rateLimits.push(until),
      runSync: async () => {
        calls += 1;
        if (calls === 1) {
          throw new CloudRateLimitError('Guardado en este equipo, esperando nube', {
            status: 429,
            retryAfterSeconds: 12,
            tag: 'too_many_write_operations',
          });
        }
      },
    });

    scheduler.notifyLocalChange();
    now += 1_000;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(calls).toBe(1);
    expect(rateLimits[0]).toBe(now + 12_000);

    now += 11_000;
    await vi.advanceTimersByTimeAsync(11_000);
    expect(calls).toBe(1);

    now += 1_000;
    await vi.advanceTimersByTimeAsync(1_000);
    expect(calls).toBe(2);
    expect(rateLimits[rateLimits.length - 1]).toBeNull();
    scheduler.dispose();
    vi.useRealTimers();
  });

  it('skips visibility-return sync when recently synced, syncs when stale or pending, and avoids double-sync while in flight', async () => {
    vi.useFakeTimers();
    let now = 300_000;
    let calls = 0;
    let releaseInFlight: (() => void) | null = null;

    const scheduler = new SyncScheduler({
      quietWindowMs: 9_000,
      cooldownMs: 25_000,
      visibilityStaleMs: 45_000,
      now: () => now,
      runSync: async () => {
        calls += 1;
        if (calls === 3) {
          await new Promise<void>((resolve) => {
            releaseInFlight = resolve;
          });
        }
      },
    });

    // Initial sync on unlock
    await scheduler.triggerNow();
    expect(calls).toBe(1);

    // Tab return 10s later with no pending changes -> skipped
    now += 10_000;
    await scheduler.triggerIfStale({ hasPendingChanges: false });
    expect(calls).toBe(1);

    // Tab return 45s after last sync -> pulls remote updates from other devices
    now += 35_000;
    await scheduler.triggerIfStale({ hasPendingChanges: false });
    expect(calls).toBe(2);

    // Hidden flush starts sync #3; returning to visible while still in flight must NOT queue a follow-up sync
    now += 5_000;
    const inFlight = scheduler.triggerNow({ force: true });
    expect(calls).toBe(3);
    void scheduler.triggerIfStale({ hasPendingChanges: false });
    releaseInFlight?.();
    await inFlight;
    await vi.advanceTimersByTimeAsync(60_000);
    expect(calls).toBe(3);

    // Tab return with pending local changes -> syncs even within visibilityStaleMs (after cooldown)
    now += 30_000;
    await scheduler.triggerIfStale({ hasPendingChanges: true });
    expect(calls).toBe(4);

    scheduler.dispose();
    vi.useRealTimers();
  });
});
