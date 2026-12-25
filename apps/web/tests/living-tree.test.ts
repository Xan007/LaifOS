import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildTreeSkeleton,
  findNearestBud,
  getAvailableBuds,
  getTreeStage,
  resolveLeafPlacements,
  TREE_SLOTS,
} from '../src/features/habits/treeGeometry';
import { evalBezier } from '../src/features/habits/treeMath';
import { createTreePhysics } from '../src/features/habits/treePhysics';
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

describe('Organic Living Tree geometry', () => {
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

  it('generates deterministic unique skeletons per habit id with millimeter-exact joint continuity', () => {
    const a1 = buildTreeSkeleton('habit-read');
    const a2 = buildTreeSkeleton('habit-read');
    const b = buildTreeSkeleton('habit-walk');

    expect(a1.trunk.path).toBe(a2.trunk.path);
    expect(a1.slots.map((s) => `${s.x},${s.y}`)).toEqual(a2.slots.map((s) => `${s.x},${s.y}`));
    expect(a1.trunk.path).not.toBe(b.trunk.path);

    // Every child branch must attach exactly on its parent Bézier curve at attachT.
    for (const branch of a1.branches) {
      if (!branch.parentId) continue;
      const parent = a1.branchMap.get(branch.parentId)!;
      const expectedJoint = evalBezier(parent.curve, branch.attachT);
      expect(Math.hypot(branch.pivotX - expectedJoint.x, branch.pivotY - expectedJoint.y)).toBeLessThan(0.25);
      // Child base radius must never exceed parent base radius (proportional taper).
      expect(branch.rStart).toBeLessThanOrEqual(parent.rStart);
    }
  });

  it.each([0, 1, 4, 15, 48, 65])(
    'anchors 100%% of %i leaves directly onto real branch curves with short connected petioles',
    (count) => {
      const skeleton = buildTreeSkeleton('habit-anchor-test');
      const items = Array.from({ length: count }, (_, i) => ({
        date: new Date(Date.UTC(2026, 0, 1 + i)).toDateString(),
        type: (i % 3 === 0 ? 'minimal' : 'full') as 'full' | 'minimal',
      }));
      const placed = resolveLeafPlacements(items, undefined, skeleton);
      expect(placed).toHaveLength(count);

      for (const leaf of placed) {
        const host = skeleton.branchMap.get(leaf.slot.branchId);
        expect(host).toBeDefined();
        const curvePt = evalBezier(host!.curve, leaf.slot.t);
        expect(Math.hypot(leaf.slot.anchorX - curvePt.x, leaf.slot.anchorY - curvePt.y)).toBeLessThan(0.25);
        // Petiole connects directly from branch centerline to leaf base (< 8px).
        const petioleDist = Math.hypot(leaf.slot.x - leaf.slot.anchorX, leaf.slot.y - leaf.slot.anchorY);
        expect(petioleDist).toBeGreaterThan(2);
        expect(petioleDist).toBeLessThan(8);
      }
    },
  );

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
    for (const bud of buds) expect(occupied.has(bud.id)).toBe(false);
    const distinctBranches = new Set(buds.map((b) => b.branchId));
    expect(distinctBranches.size).toBeGreaterThanOrEqual(5);
  });

  it('still offers anchored outer-canopy buds when all base slots are occupied on a mature tree', () => {
    const allOccupied = new Set(TREE_SLOTS.map((s) => s.id));
    const buds = getAvailableBuds(allOccupied, 7);
    expect(buds.length).toBeGreaterThanOrEqual(5);
    for (const bud of buds) expect(allOccupied.has(bud.id)).toBe(false);
  });

  it('detects the nearest magnetic bud within threshold and returns null outside', () => {
    const sample = TREE_SLOTS.slice(0, 5);
    const target = sample[2];
    const hit = findNearestBud({ x: target.x + 10, y: target.y - 8 }, sample, 42);
    expect(hit?.bud.id).toBe(target.id);
    expect(findNearestBud({ x: 0, y: 320 }, sample, 42)).toBeNull();
  });
});

describe('Interactive Living Tree physics engine', () => {
  it('deflects branches and leaves on pointer push and settles cleanly to auto-sleep', () => {
    const skeleton = buildTreeSkeleton('habit-physics');
    const placed = resolveLeafPlacements(
      [{ date: 'Mon Dec 21 2026', type: 'full' }, { date: 'Tue Dec 22 2026', type: 'minimal' }],
      undefined,
      skeleton,
    );
    const engine = createTreePhysics(skeleton, placed);
    expect(engine.isAwake()).toBe(false);

    const limb = skeleton.branchMap.get('b-front-right')!;
    const hit = engine.applyPointerMove(limb.midX - 8, limb.midY - 6, 260, 40);
    expect(hit).toBe(true);
    expect(engine.isAwake()).toBe(true);

    // Advance a few frames: branch must noticeably deflect while staying within safe angle bounds.
    let peakLimbAngle = 0;
    for (let i = 0; i < 20; i += 1) {
      engine.step(1 / 60);
      peakLimbAngle = Math.max(peakLimbAngle, Math.abs(engine.getBranchAngle(limb.id)));
    }
    expect(peakLimbAngle).toBeGreaterThan(0.5);
    expect(peakLimbAngle).toBeLessThanOrEqual(10);

    // Finer twigs react more elastically than the stiff trunk.
    expect(Math.abs(engine.getBranchAngle('trunk'))).toBeLessThan(peakLimbAngle);

    // Advance up to 4 seconds: damped spring must converge to 0 and auto-sleep.
    for (let i = 0; i < 240 && engine.isAwake(); i += 1) {
      engine.step(1 / 60);
    }
    expect(engine.isAwake()).toBe(false);
    expect(engine.getBranchAngle(limb.id)).toBe(0);
  });

  it('respects prefers-reduced-motion by suppressing impulses and keeping angles at 0', () => {
    const skeleton = buildTreeSkeleton('habit-reduced');
    const engine = createTreePhysics(skeleton, [], { reducedMotion: true });
    const limb = skeleton.branchMap.get('b-front-left')!;

    expect(engine.applyPointerMove(limb.midX, limb.midY, 300, 0)).toBe(false);
    expect(engine.applyBranchImpulse(limb.id, 60)).toBe(false);
    expect(engine.isAwake()).toBe(false);
    expect(engine.step(1 / 60)).toBe(false);
    expect(engine.getBranchAngle(limb.id)).toBe(0);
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
        setItem: (k: string, v: string) => { storage.set(k, v); },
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
