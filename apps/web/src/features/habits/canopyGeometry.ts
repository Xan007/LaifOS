import type { HabitRoot } from '@laifos/core';

// Branch tips alternate sides to distribute consecutive days across the canopy.
const tips = [
  [178, 45, -12], [94, 102, -56], [255, 78, 42], [133, 68, -35], [294, 136, 60],
  [63, 148, -60], [211, 55, 23], [118, 140, -34], [237, 121, 24], [157, 108, -8],
  [272, 161, 44], [76, 73, -40], [311, 99, 70], [143, 40, -26], [221, 150, 20],
  [47, 110, -74], [198, 94, 8], [273, 46, 37], [104, 173, -64], [247, 185, 55],
];

// Use the local calendar day so backfilling or undoing another day never moves a leaf.
export function bud(date: string) {
  const local = new Date(date);
  const day = Math.floor(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()) / 86400000);
  const [x, y, angle] = tips[Math.abs(day) % tips.length];
  const turn = Math.floor(day / tips.length) * 2.39996 + angle;
  const radius = 14 + 11 * Math.cos(day * 1.81);
  const dx = Math.cos(turn) * radius;
  const dy = Math.sin(turn) * radius;
  const scale = 0.85 + 0.14 * Math.sin(day * 2.31);
  const rotation = angle + Math.sin(turn) * 68;
  return {
    stem: `M${x} ${y}l${dx} ${dy}`,
    transform: `translate(${x + dx} ${y + dy}) rotate(${rotation}) scale(${scale})`,
  };
}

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
  tipX: number;
  tipY: number;
  width: number;
  opacity: number;
}

const PRIMARY_ANCHORS = [
  { startX: 170, dx: -58, dy: 42 },
  { startX: 190, dx: 58, dy: 40 },
  { startX: 178, dx: -20, dy: 54 },
  { startX: 184, dx: 24, dy: 52 },
  { startX: 162, dx: -102, dy: 34 },
  { startX: 198, dx: 102, dy: 36 },
  { startX: 166, dx: -82, dy: 56 },
  { startX: 194, dx: 82, dy: 55 },
] as const;

const clampX = (x: number) => Math.max(ROOT_BOUNDS.minX, Math.min(ROOT_BOUNDS.maxX, x));
const clampY = (y: number) => Math.max(ROOT_BOUNDS.minY, Math.min(ROOT_BOUNDS.maxY, y));

/**
 * Scalable 3-tier organic root layout strictly bounded inside ROOT_BOUNDS:
 * - Roots 1-8: primary underground branches
 * - Roots 9-24: finer secondary offshoots
 * - Roots 25+: subtle organic nodes distributed on existing branches (capped at <= 36 SVG elements)
 */
export function buildRootGeometry(roots: readonly HabitRoot[]): DrawnRoot[] {
  if (!roots.length) return [];
  const drawn: DrawnRoot[] = [];
  const byId = new Map<string, DrawnRoot>();

  // Keep working/recent roots prioritized when > MAX_RENDERED_ROOT_NODES exist.
  const visibleRoots =
    roots.length <= MAX_RENDERED_ROOT_NODES
      ? roots
      : [
          ...roots.slice(0, 24),
          ...roots.slice(24).slice(-(MAX_RENDERED_ROOT_NODES - 24)),
        ];

  for (let idx = 0; idx < visibleRoots.length; idx += 1) {
    const root = visibleRoots[idx];

    if (idx < 8) {
      const slot = PRIMARY_ANCHORS[idx];
      const endX = clampX(slot.startX + slot.dx);
      const endY = clampY(ROOT_BOUNDS.soilY + slot.dy);
      const ctrlX = clampX(slot.startX + slot.dx * 0.48);
      const ctrlY = clampY(ROOT_BOUNDS.soilY + slot.dy * 0.44);
      const item: DrawnRoot = {
        root,
        tier: 'primary',
        d: `M${slot.startX} ${ROOT_BOUNDS.soilY} Q${ctrlX} ${ctrlY} ${endX} ${endY}`,
        tipX: endX,
        tipY: endY,
        width: 2.35,
        opacity: 0.86,
      };
      drawn.push(item);
      byId.set(root.id, item);
      continue;
    }

    if (idx < 24) {
      const parent =
        (root.parentId && byId.get(root.parentId)) || drawn[(idx - 8) % 8];
      const subIdx = idx - 8;
      const side = (subIdx % 2 === 0 ? -1 : 1) * (parent.tipX >= 180 ? 1 : -1);
      const dx = side * (18 + (subIdx % 3) * 11);
      const dy = 12 + (subIdx % 3) * 6;
      const startX = clampX(parent.tipX - side * 4);
      const startY = clampY(Math.min(parent.tipY, ROOT_BOUNDS.maxY - 12));
      const endX = clampX(startX + dx);
      const endY = clampY(startY + dy);
      const ctrlX = clampX(startX + dx * 0.35);
      const ctrlY = clampY(startY + dy * 0.72);
      const item: DrawnRoot = {
        root,
        tier: 'secondary',
        d: `M${startX} ${startY} Q${ctrlX} ${ctrlY} ${endX} ${endY}`,
        tipX: endX,
        tipY: endY,
        width: 1.45,
        opacity: 0.62,
      };
      drawn.push(item);
      byId.set(root.id, item);
      continue;
    }

    // Tier 3 (25..36): subtle organic nodes along existing branches.
    const host = drawn[(idx * 5) % Math.min(drawn.length, 24)];
    const theta = idx * 2.39996;
    const tipX = clampX(host.tipX + Math.cos(theta) * 10);
    const tipY = clampY(host.tipY + Math.sin(theta) * 6);
    const item: DrawnRoot = {
      root,
      tier: 'node',
      d: '',
      tipX,
      tipY,
      width: 0,
      opacity: 0.56,
    };
    drawn.push(item);
    byId.set(root.id, item);
  }

  return drawn;
}
