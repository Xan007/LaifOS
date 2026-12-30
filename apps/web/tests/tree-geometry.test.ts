import { describe, expect, it } from 'vitest';
import { evalBezier } from '../src/features/habits/treeMath';
import type { HabitRoot } from '@laifos/core';
import {
  buildTreeSkeleton, resolveLeafPlacements,
  buildRootGeometry,
  MAX_RENDERED_ROOT_NODES,
  ROOT_BOUNDS,
} from '../src/features/habits/treeGeometry';

function makeRoots(count: number): HabitRoot[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `root-${i}`,
    kind: i % 3 === 0 ? 'experiment' : 'friction',
    text: `Raíz número ${i + 1}`,
    status: i % 5 === 0 ? 'working' : 'active',
    parentId: i >= 8 && i % 2 === 0 ? `root-${i % 8}` : undefined,
    createdAt: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
  }));
}

describe('Organic tapered underground root geometry', () => {
  it.each([0, 2, 8, 20, 30, 50, 60, 120])(
    'anchors primary roots inside the trunk base, keeps tips within strict soil bounds for %i roots, and caps SVG nodes',
    (count) => {
      const drawn = buildRootGeometry(makeRoots(count), 'habit-root-seed');

      expect(drawn.length).toBeLessThanOrEqual(MAX_RENDERED_ROOT_NODES);
      if (count === 0) {
        expect(drawn).toHaveLength(0);
        return;
      }

      for (const item of drawn) {
        expect(item.tipX).toBeGreaterThanOrEqual(ROOT_BOUNDS.minX);
        expect(item.tipX).toBeLessThanOrEqual(ROOT_BOUNDS.maxX);
        expect(item.tipY).toBeGreaterThanOrEqual(ROOT_BOUNDS.minY);
        expect(item.tipY).toBeLessThanOrEqual(ROOT_BOUNDS.maxY);

        if (item.tier === 'primary') {
          // Primary roots must originate directly at the trunk root flare (x in 160..200, y = soilY).
          expect(item.attachX).toBeGreaterThanOrEqual(160);
          expect(item.attachX).toBeLessThanOrEqual(200);
          expect(item.attachY).toBe(ROOT_BOUNDS.soilY);
          expect(item.d.endsWith('Z')).toBe(true);
        } else if (item.tier === 'secondary') {
          expect(item.attachY).toBeGreaterThanOrEqual(ROOT_BOUNDS.soilY);
          expect(item.attachY).toBeLessThanOrEqual(ROOT_BOUNDS.maxY);
          expect(item.d.endsWith('Z')).toBe(true);
        }
      }
    },
  );

  it('uses a taproot with limited lateral roots and capillaries as root count grows', () => {
    const drawn = buildRootGeometry(makeRoots(40), 'habit-root-seed');
    expect(drawn.filter((r) => r.tier === 'primary')).toHaveLength(5);
    expect(drawn.filter((r) => r.tier === 'secondary')).toHaveLength(MAX_RENDERED_ROOT_NODES - 5);
    expect(drawn.every(r => r.centerline && r.width > 0)).toBe(true);
  });
});

it.each([2,5,12,25,45])('attaches every joint and petiole at %i leaves', count => {
  const tree = buildTreeSkeleton('canopy', count, true);
  for (const node of tree.branches.slice(1)) {
    const parent = tree.branchMap.get(node.parentId!)!;
    expect(node.curve.p0).toEqual(evalBezier(parent.curve, node.attachT));
  }
  const logs = Array.from({length:count}, (_,i) => ({
    date: new Date(Date.UTC(2024,0,i+1)).toDateString(), type:'full' as const,
  }));
  for (const {slot} of resolveLeafPlacements(logs, undefined, tree)) {
    const point = evalBezier(tree.branchMap.get(slot.branchId)!.curve, slot.t);
    expect(Math.hypot(slot.anchorX-point.x, slot.anchorY-point.y)).toBeLessThan(.08);
    expect(Number.isFinite(slot.x + slot.y)).toBe(true);
  }
});
