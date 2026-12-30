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
  tier: 'primary' | 'secondary';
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
  { startX: 180, dx: -9, dy: 69, rStart: 3.6, bend: 25 },
  { startX: 175, dx: -94, dy: 43, rStart: 2.5, bend: -24 },
  { startX: 185, dx: 84, dy: 51, rStart: 2.4, bend: 28 },
  { startX: 178, dx: -49, dy: 59, rStart: 1.8, bend: 9 },
  { startX: 182, dx: 39, dy: 66, rStart: 1.9, bend: -20 },
];

const clampRootX = (x: number) => clamp(x, ROOT_BOUNDS.minX, ROOT_BOUNDS.maxX);
const clampRootY = (y: number) => clamp(y, ROOT_BOUNDS.soilY, ROOT_BOUNDS.maxY);

export function buildRootGeometry(roots: readonly HabitRoot[], seed = 'default'): DrawnRoot[] {
  const rng = createRng(`laifos-roots:${seed}`);
  const drawn: DrawnRoot[] = [];
  const byId = new Map<string, DrawnRoot>();

  const visible =
    roots.length <= MAX_RENDERED_ROOT_NODES
      ? roots
      : [...roots.slice(0, 24), ...roots.slice(24).slice(-(MAX_RENDERED_ROOT_NODES - 24))];

  for (let idx = 0; idx < visible.length; idx += 1) {
    const root = visible[idx];

    if (idx < 5) {
      const anchor = PRIMARY_ROOT_ANCHORS[idx];
      const density = Math.min(1, roots.length / 24);
      const slot = { ...anchor, dy: anchor.dy * (0.78 + density * 0.22), rStart: anchor.rStart * (1 + density * 0.32) };
      const wobble = (rng() - 0.5) * 10;
      const p0: Vec2 = { x: 180 + (slot.startX - 180) * .46, y: ROOT_BOUNDS.soilY };
      const p3: Vec2 = {
        x: clampRootX(slot.startX + slot.dx + wobble),
        y: clamp(ROOT_BOUNDS.soilY + slot.dy, ROOT_BOUNDS.minY, ROOT_BOUNDS.maxY),
      };
      const curve: CubicBezier = {
        p0,
        p1: { x: clampRootX(p0.x + slot.dx * 0.05 + slot.bend * 0.32), y: clampRootY(p0.y + slot.dy * 0.72) },
        p2: { x: clampRootX(p0.x + slot.dx * 0.85 - slot.bend * 0.25), y: clampRootY(p0.y + slot.dy * 0.36) },
        p3,
      };
      const item: DrawnRoot = {
        root,
        tier: 'primary',
        d: buildTaperedBranchPath(curve, slot.rStart, 0.18, { steps: 11, taperPower: 1.05, embedStart: true }),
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

    {
      const parent = (root.parentId && byId.get(root.parentId)) || drawn[(idx - 5) % 5];
      const subIdx = idx - 5;
      const attachT = clamp(0.19 + Math.floor(subIdx / 5) * 0.11 + rng() * 0.08, 0.17, 0.89);
      const origin = evalBezier(parent.curve, attachT);
      const side = (subIdx % 2 === 0 ? -1 : 1) * (parent.tipX >= 180 ? 1 : -1);
      const width = idx < 16 ? 0.94 : 0.53;
      const dx = side * (9 + rng() * 21);
      const dy = 12 + (subIdx % 3) * 6;
      const p0: Vec2 = { x: clampRootX(origin.x), y: clampRootY(origin.y) };
      const p3: Vec2 = {
        x: clampRootX(p0.x + dx),
        y: clamp(p0.y + dy, ROOT_BOUNDS.minY, ROOT_BOUNDS.maxY),
      };
      const curve: CubicBezier = {
        p0,
        p1: { x: clampRootX(p0.x + dx * 0.09), y: clampRootY(p0.y + dy * 0.56) },
        p2: { x: clampRootX(p0.x + dx * 0.72), y: clampRootY(p0.y + dy * 0.82) },
        p3,
      };
      const item: DrawnRoot = {
        root,
        tier: 'secondary',
        d: buildTaperedBranchPath(curve, width, 0.08, { steps: 7, taperPower: 0.9, embedStart: false }),
        centerline: `M${r1(p0.x)} ${r1(p0.y)} C${r1(curve.p1.x)} ${r1(curve.p1.y)} ${r1(curve.p2.x)} ${r1(curve.p2.y)} ${r1(p3.x)} ${r1(p3.y)}`,
        curve,
        attachX: r1(p0.x),
        attachY: r1(p0.y),
        tipX: r1(p3.x),
        tipY: r1(p3.y),
        width,
        opacity: 0.68,
      };
      drawn.push(item);
      byId.set(root.id, item);
      continue;
    }

  }
  return drawn;
}
