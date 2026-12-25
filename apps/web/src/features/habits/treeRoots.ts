import type { HabitRoot } from '@laifos/core';
import {
  buildTaperedBranchPath,
  clamp,
  createRng,
  evalBezier,
  r1,
  type CubicBezier,
  type Vec2,
} from './treeMath';

export const ROOT_BOUNDS = {
  soilY: 244,
  minY: 250,
  maxY: 314,
  minX: 30,
  maxX: 330,
  clipBottomY: 318,
} as const;

export const MAX_RENDERED_ROOT_NODES = 36;

export interface DrawnRoot {
  root: HabitRoot;
  tier: 'primary' | 'secondary' | 'node';
  d: string;
  centerline: string;
  curve: CubicBezier;
  attachX: number;
  attachY: number;
  tipX: number;
  tipY: number;
  width: number;
  opacity: number;
}

const PRIMARY_ROOT_ANCHORS = [
  { startX: 171, dx: -64, dy: 42, rStart: 3.9, bend: -14 },
  { startX: 189, dx: 64, dy: 40, rStart: 3.9, bend: 14 },
  { startX: 177, dx: -24, dy: 58, rStart: 3.6, bend: -10 },
  { startX: 183, dx: 26, dy: 56, rStart: 3.6, bend: 10 },
  { startX: 164, dx: -104, dy: 32, rStart: 3.3, bend: -18 },
  { startX: 196, dx: 104, dy: 34, rStart: 3.3, bend: 18 },
  { startX: 168, dx: -82, dy: 58, rStart: 3.1, bend: -12 },
  { startX: 192, dx: 82, dy: 56, rStart: 3.1, bend: 12 },
] as const;

const clampRootX = (x: number) => clamp(x, ROOT_BOUNDS.minX, ROOT_BOUNDS.maxX);
const clampRootY = (y: number) => clamp(y, ROOT_BOUNDS.soilY, ROOT_BOUNDS.maxY);

/**
 * Generates organic tapered roots anchored directly inside the trunk flare.
 * Secondary roots branch off exact parametric points on primary roots;
 * tier-3 nodes sit directly on existing root curves (0 floating elements).
 */
export function buildRootGeometry(roots: readonly HabitRoot[], seed = 'default'): DrawnRoot[] {
  if (!roots.length) return [];
  const rng = createRng(`laifos-roots:${seed}`);
  const drawn: DrawnRoot[] = [];
  const byId = new Map<string, DrawnRoot>();

  const visible =
    roots.length <= MAX_RENDERED_ROOT_NODES
      ? roots
      : [...roots.slice(0, 24), ...roots.slice(24).slice(-(MAX_RENDERED_ROOT_NODES - 24))];

  for (let idx = 0; idx < visible.length; idx += 1) {
    const root = visible[idx];

    if (idx < 8) {
      const slot = PRIMARY_ROOT_ANCHORS[idx];
      const wobble = (rng() - 0.5) * 10;
      const p0: Vec2 = { x: slot.startX, y: ROOT_BOUNDS.soilY };
      const p3: Vec2 = {
        x: clampRootX(slot.startX + slot.dx + wobble),
        y: clamp(ROOT_BOUNDS.soilY + slot.dy, ROOT_BOUNDS.minY, ROOT_BOUNDS.maxY),
      };
      const curve: CubicBezier = {
        p0,
        p1: { x: clampRootX(p0.x + slot.dx * 0.24 + slot.bend * 0.5), y: clampRootY(p0.y + slot.dy * 0.48) },
        p2: { x: clampRootX(p0.x + slot.dx * 0.68 - slot.bend * 0.45), y: clampRootY(p0.y + slot.dy * 0.64) },
        p3,
      };
      const item: DrawnRoot = {
        root,
        tier: 'primary',
        d: buildTaperedBranchPath(curve, slot.rStart, 0.72, { steps: 11, taperPower: 1.05, embedStart: true }),
        centerline: `M${r1(p0.x)} ${r1(p0.y)} C${r1(curve.p1.x)} ${r1(curve.p1.y)} ${r1(curve.p2.x)} ${r1(curve.p2.y)} ${r1(p3.x)} ${r1(p3.y)}`,
        curve,
        attachX: r1(p0.x),
        attachY: r1(p0.y),
        tipX: r1(p3.x),
        tipY: r1(p3.y),
        width: slot.rStart,
        opacity: 0.88,
      };
      drawn.push(item);
      byId.set(root.id, item);
      continue;
    }

    if (idx < 24) {
      const parent = (root.parentId && byId.get(root.parentId)) || drawn[(idx - 8) % 8];
      const subIdx = idx - 8;
      const attachT = clamp(0.38 + (subIdx % 3) * 0.2, 0.35, 0.78);
      const origin = evalBezier(parent.curve, attachT);
      const side = (subIdx % 2 === 0 ? -1 : 1) * (parent.tipX >= 180 ? 1 : -1);
      const dx = side * (16 + (subIdx % 3) * 10);
      const dy = 12 + (subIdx % 3) * 6;
      const p0: Vec2 = { x: clampRootX(origin.x), y: clampRootY(origin.y) };
      const p3: Vec2 = {
        x: clampRootX(p0.x + dx),
        y: clamp(p0.y + dy, ROOT_BOUNDS.minY, ROOT_BOUNDS.maxY),
      };
      const curve: CubicBezier = {
        p0,
        p1: { x: clampRootX(p0.x + dx * 0.32), y: clampRootY(p0.y + dy * 0.56) },
        p2: { x: clampRootX(p0.x + dx * 0.72), y: clampRootY(p0.y + dy * 0.82) },
        p3,
      };
      const item: DrawnRoot = {
        root,
        tier: 'secondary',
        d: buildTaperedBranchPath(curve, 2.0, 0.65, { steps: 7, taperPower: 0.9, embedStart: false }),
        centerline: `M${r1(p0.x)} ${r1(p0.y)} C${r1(curve.p1.x)} ${r1(curve.p1.y)} ${r1(curve.p2.x)} ${r1(curve.p2.y)} ${r1(p3.x)} ${r1(p3.y)}`,
        curve,
        attachX: r1(p0.x),
        attachY: r1(p0.y),
        tipX: r1(p3.x),
        tipY: r1(p3.y),
        width: 2.0,
        opacity: 0.68,
      };
      drawn.push(item);
      byId.set(root.id, item);
      continue;
    }

    const host = drawn[(idx * 5) % Math.min(drawn.length, 24)];
    const t = clamp(0.28 + ((idx * 0.19) % 0.62), 0.25, 0.9);
    const onCurve = evalBezier(host.curve, t);
    const tipX = r1(clampRootX(onCurve.x));
    const tipY = r1(clamp(onCurve.y, ROOT_BOUNDS.minY, ROOT_BOUNDS.maxY));
    const item: DrawnRoot = {
      root,
      tier: 'node',
      d: '',
      centerline: '',
      curve: host.curve,
      attachX: tipX,
      attachY: tipY,
      tipX,
      tipY,
      width: 0,
      opacity: 0.62,
    };
    drawn.push(item);
    byId.set(root.id, item);
  }

  return drawn;
}
