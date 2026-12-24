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

export interface DrawnRoot {
  root: HabitRoot;
  d: string;
  tipX: number;
  tipY: number;
  width: number;
}

// Deterministic organic root layout under the ground line so each friction & experiment grows downward.
export function buildRootGeometry(roots: readonly HabitRoot[]): DrawnRoot[] {
  if (!roots.length) return [];
  const byId = new Map(roots.map((r) => [r.id, r]));
  const drawn = new Map<string, DrawnRoot>();
  const anchors = [
    { startX: 170, dx: -52, dy: 42 },
    { startX: 190, dx: 54, dy: 40 },
    { startX: 180, dx: -16, dy: 56 },
    { startX: 183, dx: 22, dy: 52 },
    { startX: 162, dx: -92, dy: 34 },
    { startX: 198, dx: 92, dy: 36 },
  ];
  let topIndex = 0;
  const childCount = new Map<string, number>();

  for (const root of roots) {
    const parent =
      root.parentId && root.parentId !== root.id && byId.has(root.parentId)
        ? drawn.get(root.parentId)
        : undefined;

    if (!parent) {
      const slot = anchors[topIndex % anchors.length];
      const depthLayer = Math.floor(topIndex / anchors.length);
      topIndex += 1;
      const side = slot.dx >= 0 ? 1 : -1;
      const spread = slot.dx + side * depthLayer * 14;
      const drop = slot.dy + depthLayer * 10;
      const endX = Math.max(36, Math.min(324, slot.startX + spread));
      const endY = Math.min(322, 244 + drop);
      const ctrlX = slot.startX + spread * 0.45;
      const ctrlY = 244 + drop * 0.42;
      drawn.set(root.id, {
        root,
        d: `M${slot.startX} 244 Q${ctrlX} ${ctrlY} ${endX} ${endY}`,
        tipX: endX,
        tipY: endY,
        width: 2.6,
      });
    } else {
      const siblingIdx = childCount.get(parent.root.id) ?? 0;
      childCount.set(parent.root.id, siblingIdx + 1);
      const side = (parent.tipX >= 180 ? 1 : -1) * (siblingIdx % 2 === 0 ? 1 : -1);
      const dx = side * (22 + (siblingIdx % 3) * 10);
      const dy = 20 + (siblingIdx % 2) * 8;
      const endX = Math.max(34, Math.min(326, parent.tipX + dx));
      const endY = Math.min(326, parent.tipY + dy);
      const ctrlX = parent.tipX + dx * 0.3;
      const ctrlY = parent.tipY + dy * 0.72;
      drawn.set(root.id, {
        root,
        d: `M${parent.tipX} ${parent.tipY} Q${ctrlX} ${ctrlY} ${endX} ${endY}`,
        tipX: endX,
        tipY: endY,
        width: 1.7,
      });
    }
  }
  return [...drawn.values()];
}
