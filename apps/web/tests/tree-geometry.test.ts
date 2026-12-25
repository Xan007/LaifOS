import { describe, expect, it } from 'vitest';
import type { HabitRoot } from '@laifos/core';
import {
  buildRootGeometry,
  MAX_RENDERED_ROOT_NODES,
  ROOT_BOUNDS,
} from '../src/features/habits/canopyGeometry';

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

function extractPathYs(d: string): number[] {
  const ys: number[] = [];
  const re = /[MQ]\s*(-?\d+(?:\.\d+)?)\s+(-?\d+(?:\.\d+)?)/g;
  let match: RegExpExecArray | null;
  while ((match = re.exec(d)) !== null) {
    ys.push(Number(match[2]));
  }
  const qEnd = /Q\s*-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+-?\d+(?:\.\d+)?\s+(-?\d+(?:\.\d+)?)/g;
  while ((match = qEnd.exec(d)) !== null) {
    ys.push(Number(match[1]));
  }
  return ys;
}

describe('Scalable underground root geometry', () => {
  it.each([0, 8, 20, 60, 120])(
    'keeps 100%% of coordinates inside strict soil bounds for %i roots and caps SVG nodes',
    (count) => {
      const drawn = buildRootGeometry(makeRoots(count));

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

        for (const y of extractPathYs(item.d)) {
          expect(y).toBeGreaterThanOrEqual(ROOT_BOUNDS.soilY);
          expect(y).toBeLessThanOrEqual(ROOT_BOUNDS.maxY);
        }
      }
    },
  );

  it('uses primary, secondary, and organic node tiers as root count grows', () => {
    const drawn = buildRootGeometry(makeRoots(40));
    expect(drawn.filter((r) => r.tier === 'primary')).toHaveLength(8);
    expect(drawn.filter((r) => r.tier === 'secondary')).toHaveLength(16);
    expect(drawn.filter((r) => r.tier === 'node')).toHaveLength(MAX_RENDERED_ROOT_NODES - 24);
  });
});
