import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  findNearestBud,
  getAvailableBuds,
  getTreeStage,
  resolveLeafPlacements,
  TREE_SLOTS,
} from '../src/features/habits/tree-geometry';
import {
  _resetAudioContextForTests,
  isSoundEnabled,
  playBranchMagnet,
  playCheckSoft,
  playLeafPickup,
  playLeafPlant,
  setSoundEnabled,
  triggerHaptic,
} from '../src/lib/sound-haptics';

describe('Living Tree geometry', () => {
  it('progresses through all 4 growth stages smoothly', () => {
    expect(getTreeStage(0).id).toBe('sprout');
    expect(getTreeStage(2).id).toBe('sprout');
    expect(getTreeStage(3).id).toBe('young');
    expect(getTreeStage(9).id).toBe('young');
    expect(getTreeStage(10).id).toBe('lush');
    expect(getTreeStage(24).id).toBe('lush');
    expect(getTreeStage(25).id).toBe('mature');
    expect(getTreeStage(30).blossomCount).toBe(7);
  });

  it('honors saved slotId and assigns deterministic non-overlapping slots to legacy leaves', () => {
    const items = [
      { date: 'Mon Dec 21 2026', type: 'full' as const },
      { date: 'Tue Dec 22 2026', type: 'minimal' as const },
      { date: 'Wed Dec 23 2026', type: 'full' as const },
    ];
    const saved = { 'Wed Dec 23 2026': 'fr1' };

    const first = resolveLeafPlacements(items, saved);
    const second = resolveLeafPlacements(items, saved);

    expect(first[2].slot.id).toBe('fr1');
    expect(first.map((l) => l.slot.id)).toEqual(second.map((l) => l.slot.id));
    expect(new Set(first.map((l) => l.slot.id)).size).toBe(3);
  });

  it('returns unoccupied buds spread across branches without overlapping existing leaves', () => {
    const occupied = new Set(['c1', 'ft1', 'fl1', 'fr1']);
    const buds = getAvailableBuds(occupied, 7);

    expect(buds.length).toBe(7);
    for (const bud of buds) {
      expect(occupied.has(bud.id)).toBe(false);
    }
    const distinctBranches = new Set(buds.map((b) => b.branchId));
    expect(distinctBranches.size).toBeGreaterThanOrEqual(5);
  });

  it('still offers outer-canopy buds when all 32 base slots are occupied on a mature tree', () => {
    const allOccupied = new Set(TREE_SLOTS.map((s) => s.id));
    const buds = getAvailableBuds(allOccupied, 7);
    expect(buds.length).toBeGreaterThanOrEqual(5);
    for (const bud of buds) {
      expect(allOccupied.has(bud.id)).toBe(false);
    }
  });

  it('detects the nearest magnetic bud within threshold and returns null outside', () => {
    const sample = TREE_SLOTS.slice(0, 5);
    const target = sample[2];
    const hit = findNearestBud({ x: target.x + 10, y: target.y - 8 }, sample, 42);
    expect(hit?.bud.id).toBe(target.id);

    const miss = findNearestBud({ x: 0, y: 320 }, sample, 42);
    expect(miss).toBeNull();
  });
});

describe('sound-haptics engine', () => {
  beforeEach(() => {
    _resetAudioContextForTests();
  });

  it('fails silently when AudioContext and navigator.vibrate are unavailable', () => {
    expect(() => playLeafPickup()).not.toThrow();
    expect(() => playBranchMagnet()).not.toThrow();
    expect(() => playLeafPlant('full')).not.toThrow();
    expect(() => playLeafPlant('minimal')).not.toThrow();
    expect(() => playCheckSoft()).not.toThrow();
    expect(() => triggerHaptic('medium')).not.toThrow();
    expect(() => triggerHaptic('selection')).not.toThrow();
  });

  it('respects disabled sound toggle when window & AudioContext exist', () => {
    const storage = new Map<string, string>();
    const createOscillator = vi.fn();
    class FakeAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      createOscillator = createOscillator;
      createGain = vi.fn();
      resume = vi.fn().mockResolvedValue(undefined);
    }

    const fakeWindow = {
      localStorage: {
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storage.set(k, v);
        },
      },
      dispatchEvent: vi.fn(),
      AudioContext: FakeAudioContext,
    };

    vi.stubGlobal('window', fakeWindow);
    try {
      setSoundEnabled(false);
      expect(isSoundEnabled()).toBe(false);
      playLeafPlant('full');
      playCheckSoft();
      expect(createOscillator).not.toHaveBeenCalled();

      setSoundEnabled(true);
      expect(isSoundEnabled()).toBe(true);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
