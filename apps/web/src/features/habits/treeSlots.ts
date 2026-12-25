import { clamp, evalBezier, evalBezierTangent, r1, type Vec2 } from './treeMath';
import type { PlacedLeaf, TreeBranchNode, TreeSkeleton, TreeSlot, TreeStageInfo } from './treeSpecs';

export function makeSlotOnBranch(
  branch: TreeBranchNode,
  id: string,
  t: number,
  side: 1 | -1,
  angleSpread: number,
  scale: number,
  variant: 0 | 1 | 2,
): TreeSlot {
  const anchor = evalBezier(branch.curve, t);
  const tan = evalBezierTangent(branch.curve, t);
  const baseRad = Math.atan2(tan.y, tan.x);
  const leafRad = t >= 0.94 ? baseRad + side * 0.16 : baseRad + side * angleSpread;
  const petioleLen = t >= 0.94 ? 4.2 : 5.6;
  const leafX = r1(anchor.x + Math.cos(leafRad) * petioleLen);
  const leafY = r1(anchor.y + Math.sin(leafRad) * petioleLen);
  const ctrlX = r1(anchor.x + Math.cos(baseRad + side * angleSpread * 0.55) * (petioleLen * 0.55));
  const ctrlY = r1(anchor.y + Math.sin(baseRad + side * angleSpread * 0.55) * (petioleLen * 0.55));
  const angleDeg = r1((leafRad * 180) / Math.PI + 90);
  const ax = r1(anchor.x);
  const ay = r1(anchor.y);

  return {
    id,
    branchId: branch.id,
    layer: branch.layer,
    t,
    anchorX: ax,
    anchorY: ay,
    x: leafX,
    y: leafY,
    stemStartX: ax,
    stemStartY: ay,
    petiolePath: `M${ax} ${ay} Q${ctrlX} ${ctrlY} ${leafX} ${leafY}`,
    angle: angleDeg,
    scale: r1(scale),
    variant,
  };
}

export function getTreeStage(totalLeaves: number): TreeStageInfo {
  if (totalLeaves <= 2) return { id: 'sprout', label: 'Brote', haloRadius: 72, haloOpacity: 0.14, blossomCount: 0, moteCount: 3 };
  if (totalLeaves <= 9) return { id: 'young', label: 'Joven', haloRadius: 96, haloOpacity: 0.2, blossomCount: totalLeaves >= 7 ? 2 : 0, moteCount: 3 };
  if (totalLeaves <= 24) return { id: 'lush', label: 'Frondoso', haloRadius: 118, haloOpacity: 0.26, blossomCount: totalLeaves >= 15 ? 4 : 2, moteCount: 4 };
  return { id: 'mature', label: 'Maduro', haloRadius: 136, haloOpacity: 0.32, blossomCount: totalLeaves >= 30 ? 7 : 5, moteCount: 5 };
}

function dayIndex(date: string): number {
  const local = new Date(date);
  return Number.isNaN(local.getTime())
    ? 0
    : Math.floor(Date.UTC(local.getFullYear(), local.getMonth(), local.getDate()) / 86400000);
}

/** Creates an overflow leaf slot mathematically anchored onto a real branch/twig curve. */
export function makeAnchoredOverflowSlot(
  skeleton: TreeSkeleton,
  id: string,
  index: number,
  seedOffset: number,
): TreeSlot {
  const hosts = skeleton.branches.filter((b) => b.depth > 0);
  const host = hosts[(index + Math.abs(seedOffset)) % hosts.length];
  const pass = Math.floor(index / hosts.length);
  const t = clamp(0.32 + ((index * 0.27 + pass * 0.13) % 0.64), 0.28, 0.96);
  const side: 1 | -1 = (index + pass) % 2 === 0 ? 1 : -1;
  return makeSlotOnBranch(
    host,
    id,
    t,
    side,
    0.56 + (index % 4) * 0.12,
    clamp(0.86 - pass * 0.04, 0.72, 0.88),
    (index % 3) as 0 | 1 | 2,
  );
}

export function resolveLeafPlacementsForSkeleton(
  items: readonly { date: string; type: 'full' | 'minimal' }[],
  skeleton: TreeSkeleton,
  leafSlots?: Record<string, string>,
): PlacedLeaf[] {
  const slotById = new Map(skeleton.slots.map((s) => [s.id, s]));
  const occupied = new Set<string>();
  const resolved = new Map<string, TreeSlot>();

  for (const item of items) {
    const saved = leafSlots?.[item.date];
    if (!saved) continue;
    const direct = slotById.get(saved);
    if (direct && !occupied.has(direct.id)) {
      occupied.add(direct.id);
      resolved.set(item.date, direct);
      continue;
    }
    const budMatch = /-bud-(\d+)-(\d+)$/.exec(saved);
    if (budMatch && !occupied.has(saved)) {
      const idx = Number(budMatch[1]) * 13 + Number(budMatch[2]);
      occupied.add(saved);
      resolved.set(item.date, makeAnchoredOverflowSlot(skeleton, saved, idx, idx));
    }
  }

  let overflowIdx = 0;
  for (const item of items) {
    if (resolved.has(item.date)) continue;
    const start = Math.abs(dayIndex(item.date)) % skeleton.slots.length;
    let picked: TreeSlot | undefined;
    for (let offset = 0; offset < skeleton.slots.length; offset += 1) {
      const candidate = skeleton.slots[(start + offset) % skeleton.slots.length];
      if (!occupied.has(candidate.id)) {
        picked = candidate;
        occupied.add(candidate.id);
        break;
      }
    }
    resolved.set(
      item.date,
      picked ?? makeAnchoredOverflowSlot(skeleton, `ext-${overflowIdx}`, overflowIdx++, dayIndex(item.date)),
    );
  }

  return items.map((item) => {
    const slot = resolved.get(item.date)!;
    return {
      date: item.date,
      type: item.type,
      slot,
      stem: slot.petiolePath,
      transform: `translate(${slot.x} ${slot.y}) rotate(${slot.angle}) scale(${slot.scale})`,
    };
  });
}

export function getAvailableBudsForSkeleton(
  occupiedSlotIds: ReadonlySet<string>,
  skeleton: TreeSkeleton,
  maxBuds = 7,
): TreeSlot[] {
  const free = skeleton.slots.filter((slot) => !occupiedSlotIds.has(slot.id));
  if (free.length === 0) {
    const ring = Math.floor(occupiedSlotIds.size / skeleton.slots.length) + 1;
    return Array.from({ length: maxBuds }, (_, i) =>
      makeAnchoredOverflowSlot(skeleton, `outer-bud-${ring}-${i}`, occupiedSlotIds.size + i, i * 3),
    );
  }
  if (free.length <= maxBuds) return free;

  const byLimb = new Map<string, TreeSlot[]>();
  for (const slot of free) {
    const branch = skeleton.branchMap.get(slot.branchId);
    const key = branch?.depth === 2 && branch.parentId ? branch.parentId : slot.branchId;
    const bucket = byLimb.get(key) ?? [];
    bucket.push(slot);
    byLimb.set(key, bucket);
  }

  const picked: TreeSlot[] = [];
  const buckets = [...byLimb.values()];
  for (let round = 0; picked.length < maxBuds; round += 1) {
    let added = false;
    for (const bucket of buckets) {
      if (bucket[round]) {
        picked.push(bucket[round]);
        added = true;
        if (picked.length >= maxBuds) break;
      }
    }
    if (!added) break;
  }
  return picked;
}

export function findNearestBud(
  point: Vec2,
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
