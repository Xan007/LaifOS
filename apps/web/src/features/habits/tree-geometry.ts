import {
  LEAF_PATHS,
  MILESTONE_BLOSSOMS,
  TREE_BRANCHES,
  TREE_SLOTS,
  type BranchLayer,
  type TreeBranch,
  type TreeSlot,
} from './tree-data';

export { LEAF_PATHS, MILESTONE_BLOSSOMS, TREE_BRANCHES, TREE_SLOTS };
export type { BranchLayer, TreeBranch, TreeSlot };

export type TreeStageId = 'sprout' | 'young' | 'lush' | 'mature';

export interface TreeStageInfo {
  id: TreeStageId;
  label: string;
  haloRadius: number;
  haloOpacity: number;
  blossomCount: number;
  moteCount: number;
}

export interface PlacedLeaf {
  date: string;
  type: 'full' | 'minimal';
  slot: TreeSlot;
  stem: string;
  transform: string;
}

export function getTreeStage(totalLeaves: number): TreeStageInfo {
  if (totalLeaves <= 2) {
    return { id: 'sprout', label: 'Brote', haloRadius: 72, haloOpacity: 0.14, blossomCount: 0, moteCount: 3 };
  }
  if (totalLeaves <= 9) {
    return { id: 'young', label: 'Joven', haloRadius: 96, haloOpacity: 0.2, blossomCount: totalLeaves >= 7 ? 2 : 0, moteCount: 3 };
  }
  if (totalLeaves <= 24) {
    return { id: 'lush', label: 'Frondoso', haloRadius: 118, haloOpacity: 0.26, blossomCount: totalLeaves >= 15 ? 4 : 2, moteCount: 4 };
  }
  return {
    id: 'mature',
    label: 'Maduro',
    haloRadius: 136,
    haloOpacity: 0.32,
    blossomCount: totalLeaves >= 30 ? 7 : 5,
    moteCount: 5,
  };
}

function dayIndex(date: string): number {
  const local = new Date(date);
  if (Number.isNaN(local.getTime())) return 0;
  return Math.floor(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()) / 86400000);
}

function makeOverflowSlot(date: string, index: number): TreeSlot {
  const base = TREE_SLOTS[index % TREE_SLOTS.length];
  const ring = Math.floor(index / TREE_SLOTS.length) + 1;
  const theta = (dayIndex(date) * 2.39996 + index) % (Math.PI * 2);
  const dist = 11 + ring * 5;
  return {
    ...base,
    id: `${base.id}-ext-${ring}-${index}`,
    x: Math.max(36, Math.min(324, base.x + Math.cos(theta) * dist)),
    y: Math.max(24, Math.min(204, base.y + Math.sin(theta) * dist)),
    stemStartX: base.x,
    stemStartY: base.y,
    angle: base.angle + Math.sin(theta) * 26,
    scale: Math.max(0.76, base.scale - 0.06),
  };
}

function parseOuterBudSlot(slotId: string, slotById: ReadonlyMap<string, TreeSlot>): TreeSlot | undefined {
  const m = /^([a-z0-9]+)-bud-(\d+)-(\d+)$/.exec(slotId);
  if (!m) return undefined;
  const base = slotById.get(m[1]);
  if (!base) return undefined;
  const ring = Number(m[2]);
  const i = Number(m[3]);
  const theta = ((ring * TREE_SLOTS.length + i) * 2.39996) % (Math.PI * 2);
  const dist = 12 + (ring % 3) * 4;
  return {
    ...base,
    id: slotId,
    x: Math.max(38, Math.min(322, base.x + Math.cos(theta) * dist)),
    y: Math.max(26, Math.min(200, base.y + Math.sin(theta) * dist)),
    stemStartX: base.x,
    stemStartY: base.y,
    angle: base.angle + Math.sin(theta) * 22,
    scale: Math.max(0.78, base.scale - 0.05),
  };
}

export function resolveLeafPlacements(
  items: readonly { date: string; type: 'full' | 'minimal' }[],
  leafSlots?: Record<string, string>,
): PlacedLeaf[] {
  const slotById = new Map(TREE_SLOTS.map((s) => [s.id, s]));
  const occupied = new Set<string>();
  const resolved = new Map<string, TreeSlot>();

  for (const item of items) {
    const saved = leafSlots?.[item.date];
    const match = saved ? (slotById.get(saved) ?? parseOuterBudSlot(saved, slotById)) : undefined;
    if (match && !occupied.has(match.id)) {
      occupied.add(match.id);
      resolved.set(item.date, match);
    }
  }

  let overflowCount = 0;
  for (const item of items) {
    if (resolved.has(item.date)) continue;
    const start = Math.abs(dayIndex(item.date)) % TREE_SLOTS.length;
    let picked: TreeSlot | undefined;
    for (let offset = 0; offset < TREE_SLOTS.length; offset += 1) {
      const candidate = TREE_SLOTS[(start + offset) % TREE_SLOTS.length];
      if (!occupied.has(candidate.id)) {
        picked = candidate;
        occupied.add(candidate.id);
        break;
      }
    }
    resolved.set(item.date, picked ?? makeOverflowSlot(item.date, overflowCount++));
  }

  return items.map((item) => {
    const slot = resolved.get(item.date)!;
    return {
      date: item.date,
      type: item.type,
      slot,
      stem: `M${slot.stemStartX} ${slot.stemStartY}L${slot.x} ${slot.y}`,
      transform: `translate(${slot.x} ${slot.y}) rotate(${slot.angle}) scale(${slot.scale})`,
    };
  });
}

export function getAvailableBuds(occupiedSlotIds: ReadonlySet<string>, maxBuds = 7): TreeSlot[] {
  const free = TREE_SLOTS.filter((slot) => !occupiedSlotIds.has(slot.id));
  if (free.length === 0) {
    // Mature tree (> 32 leaves): offer fresh outer-canopy buds across distinct branches.
    const count = Math.min(maxBuds, TREE_BRANCHES.length);
    const ring = Math.floor(occupiedSlotIds.size / TREE_SLOTS.length) + 1;
    const out: TreeSlot[] = [];
    for (let i = 0; i < count; i += 1) {
      const branch = TREE_BRANCHES[i];
      const base = TREE_SLOTS.find((s) => s.branchId === branch.id) ?? TREE_SLOTS[i];
      const theta = ((occupiedSlotIds.size + i) * 2.39996) % (Math.PI * 2);
      const dist = 12 + (ring % 3) * 4;
      out.push({
        ...base,
        id: `${base.id}-bud-${ring}-${i}`,
        x: Math.max(38, Math.min(322, base.x + Math.cos(theta) * dist)),
        y: Math.max(26, Math.min(200, base.y + Math.sin(theta) * dist)),
        stemStartX: base.x,
        stemStartY: base.y,
        angle: base.angle + Math.sin(theta) * 22,
        scale: Math.max(0.78, base.scale - 0.05),
      });
    }
    return out;
  }
  if (free.length <= maxBuds) return free;

  const byBranch = new Map<string, TreeSlot[]>();
  for (const slot of free) {
    const bucket = byBranch.get(slot.branchId) ?? [];
    bucket.push(slot);
    byBranch.set(slot.branchId, bucket);
  }

  const picked: TreeSlot[] = [];
  const buckets = [...byBranch.values()];
  let round = 0;
  while (picked.length < maxBuds) {
    let added = false;
    for (const bucket of buckets) {
      if (bucket[round]) {
        picked.push(bucket[round]);
        added = true;
        if (picked.length >= maxBuds) break;
      }
    }
    if (!added) break;
    round += 1;
  }
  return picked;
}

export function findNearestBud(
  point: { x: number; y: number },
  buds: readonly TreeSlot[],
  threshold = 42,
): { bud: TreeSlot; distance: number } | null {
  let best: TreeSlot | null = null;
  let bestDist = Infinity;
  for (const bud of buds) {
    const dist = Math.hypot(bud.x - point.x, bud.y - point.y);
    if (dist <= threshold && dist < bestDist) {
      bestDist = dist;
      best = bud;
    }
  }
  return best ? { bud: best, distance: bestDist } : null;
}
