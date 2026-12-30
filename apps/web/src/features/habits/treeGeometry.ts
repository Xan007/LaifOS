import { crownHitTest, crownPoint, crownScale } from './treeLeaves';
import { growthPhase } from '@laifos/core';
import { species, type Species } from './species';
import {
  buildBarkHighlightPath,
  buildTaperedBranchPath,
  clamp,
  createRng,
  evalBezier,
  evalBezierTangent,
  evalBranchRadius,
  r1,
  type CubicBezier,
  type Vec2,
} from './treeMath';
import {
  findNearestBud,
  getAvailableBudsForSkeleton,
  getTreeStage,
  makeSlotOnBranch,
  resolveLeafPlacementsForSkeleton,
} from './treeSlots';
import {
  LEAF_PATHS,
  LIMB_SPECS,
  type BranchLayer,
  type PlacedLeaf,
  type TreeBlossom,
  type TreeBranchNode,
  type TreeSkeleton,
  type TreeSlot,
  type TreeStageId,
  type TreeStageInfo,
} from './treeSpecs';

export { findNearestBud, getTreeStage, LEAF_PATHS, LIMB_SPECS };
export type {
  BranchLayer,
  PlacedLeaf,
  TreeBlossom,
  TreeBranchNode,
  TreeSkeleton,
  TreeSlot,
  TreeStageId,
  TreeStageInfo,
};
export { buildRootGeometry, MAX_RENDERED_ROOT_NODES, ROOT_BOUNDS, type DrawnRoot } from './treeRoots';

/** Procedurally builds a deterministic, articulated organic tree skeleton for a habit seed. */
export function buildTreeSkeleton(seed = 'default', count = 35, rooted = false, kind: Species = 'oak'): TreeSkeleton {
  const rng = createRng(`laifos-tree:${seed}`);
  const jitter = (amp: number) => (rng() - 0.5) * 2 * amp;

  const form = species[kind];
  const phase = growthPhase(count).index;
  const lean = form.bend + jitter(5);
  const trunkBase: Vec2 = { x: 180, y: 245 };
  const trunkTop: Vec2 = { x: 180 + lean * 0.55, y: 144 - Math.min(phase, 6) * 4 + jitter(4) };
  const trunkCurve: CubicBezier = {
    p0: trunkBase,
    p1: { x: (kind === 'olive' && count >= 3 ? 152 : 170) + lean * 0.25, y: 204 },
    p2: { x: 200 + lean * 0.85, y: 164 },
    p3: trunkTop,
  };
  const maxTwigs = count < 8 ? 0 : count < 10 ? 1 : count < 15 ? 2 : 3;
  const activeLimbIds =
    count < 3
      ? new Set(['b-front-left', 'b-front-right'])
      : count < 8
        ? new Set(['b-front-left', 'b-front-right', 'b-back-crown'])
        : count < 10
          ? new Set(['b-front-left', 'b-front-right', 'b-back-crown', 'b-front-top'])
          : null;
  const baseSpan = [0.52, 0.65, 0.76, 0.84, 0.91, 0.96, 1, 1.03, 1.06][phase];
  const span = count < 2 ? 0.44 : baseSpan;
  const trunkRStart = (3.6 + phase * 0.67) * form.weight + Number(rooted);
  const trunkREnd = 2.7 * span;
  const trunkFlare = (rooted ? 7 : 5) * span;
  const trunkMid = evalBezier(trunkCurve, 0.52);

  const trunk: TreeBranchNode = {
    id: 'trunk',
    parentId: null,
    depth: 0,
    layer: 'front',
    attachT: 0,
    pivotX: trunkBase.x,
    pivotY: trunkBase.y,
    tipX: r1(trunkTop.x),
    tipY: r1(trunkTop.y),
    midX: r1(trunkMid.x),
    midY: r1(trunkMid.y),
    rStart: trunkRStart,
    rEnd: trunkREnd,
    curve: trunkCurve,
    path: buildTaperedBranchPath(trunkCurve, trunkRStart, trunkREnd, {
      steps: 14,
      taperPower: 0.92,
      flareAmount: trunkFlare,
      flareSpan: 0.28,
      embedStart: false,
      roundTip: true,
    }),
    highlightPath: buildBarkHighlightPath(trunkCurve, trunkRStart, trunkREnd, trunkFlare * 0.45),
    swayDeg: 0.56,
    swayDuration: 8.4,
    swayDelay: 0,
    flexDir: 1,
    children: [],
  };

  const allBranches: TreeBranchNode[] = [trunk];
  const branchMap = new Map<string, TreeBranchNode>([[trunk.id, trunk]]);
  const slotsByLimb: TreeSlot[][] = [];
  const blossoms: TreeBlossom[] = [];
  const blossomThresholds = [7, 7, 15, 15, 25, 30, 30];

  for (let lIdx = 0; lIdx < LIMB_SPECS.length; lIdx += 1) {
    const spec = LIMB_SPECS[lIdx];
    if (activeLimbIds && !activeLimbIds.has(spec.id)) continue;
    const sprout = count < 3;
    const side = spec.flexDir;
    const attachT = sprout ? (side < 0 ? 0.87 : 0.98) : spec.attachT;
    const attach = evalBezier(trunkCurve, attachT);
    const angle = (32 + jitter(9)) * Math.PI / 180;
    const lift = sprout ? 9 : 34 * span;
    const parentR = evalBranchRadius(attachT, trunkRStart, trunkREnd, 0.92, trunkFlare, 0.28);
    const rStart = sprout ? 1.35 : Math.min(trunkRStart, clamp(parentR * spec.rFactor, 1.4, 4.6));
    const spread = span * form.width * (kind === 'cypress' ? 1.32 - attachT * .75 : 1);
    const rise = span * form.rise * (count < 8 ? 1.35 : 1);
    const arch = kind === 'willow' ? 14 : kind === 'cherry' ? -4 : 0;
    const narrow = kind === 'cypress' || kind === 'poplar';
    const width = narrow ? (kind === 'cypress' ? .29 : .55) : .94;
    const levels = kind === 'cypress' ? [111, 98, 58, 161, 139, 89]
      : narrow ? [91, 74, 46, 154, 139, 67]
      : kind === 'olive' ? [107, 104, 81, 130, 119, 88] : [92, 86, 65, 130, 119, 69];
    const tip = sprout
      ? { x: attach.x + side * 19, y: attach.y - (side < 0 ? 14 : 21) }
      : crownPoint(180 + spec.dx * width + jitter(6), levels[lIdx] + jitter(6), crownScale(count));
    const limbCurve: CubicBezier = {
      p0: attach,
      p1: { x: attach.x + side * lift * Math.tan(angle), y: attach.y - lift },
      p2: sprout ? { x: tip.x - side * 8, y: tip.y + 4 } : {
        x: attach.x + spec.ctrl2.x * spread + jitter(6),
        y: count < 8 ? tip.y + 23 : attach.y + spec.ctrl2.y * rise - arch - 10 + jitter(5),
      },
      p3: tip,
    };
    const limbMid = evalBezier(limbCurve, 0.55);

    const limb: TreeBranchNode = {
      id: spec.id,
      parentId: trunk.id,
      depth: 1,
      layer: spec.layer,
      attachT,
      pivotX: r1(attach.x),
      pivotY: r1(attach.y),
      tipX: r1(tip.x),
      tipY: r1(tip.y),
      midX: r1(limbMid.x),
      midY: r1(limbMid.y),
      rStart: r1(rStart),
      rEnd: spec.rEnd,
      curve: limbCurve,
      path: buildTaperedBranchPath(limbCurve, rStart, spec.rEnd, { steps: 10, taperPower: 0.85 }),
      highlightPath: buildBarkHighlightPath(limbCurve, rStart, spec.rEnd, 0, 6),
      swayDeg: 0.96,
      swayDuration: spec.swayDuration,
      swayDelay: spec.swayDelay,
      flexDir: spec.flexDir,
      children: [],
    };

    trunk.children.push(limb);
    allBranches.push(limb);
    branchMap.set(limb.id, limb);

    const limbSlots: TreeSlot[] = [];
    let slotCounter = 1;
    limbSlots.push(
      makeSlotOnBranch(limb, `${spec.prefix}${slotCounter++}`, 0.97, spec.flexDir, 0.25, sprout ? 2.2 : count < 8 ? 1.65 : 1.05, (lIdx % 3) as 0 | 1 | 2),
      makeSlotOnBranch(limb, `${spec.prefix}${slotCounter++}`, count < 8 ? 0.53 : 0.72, spec.flexDir, 0.72, count < 8 ? 1.25 : 0.92, ((lIdx + 1) % 3) as 0 | 1 | 2),
    );

    if (lIdx < blossomThresholds.length) {
      const bp = evalBezier(limbCurve, 0.78);
      blossoms.push({ id: `blossom-${lIdx}`, branchId: limb.id, x: r1(bp.x), y: r1(bp.y), threshold: blossomThresholds[lIdx] });
    }

    for (let tIdx = 0; tIdx < Math.min(maxTwigs, spec.twigs.length); tIdx += 1) {
      const tSpec = spec.twigs[tIdx];
      const twigOrigin = evalBezier(limbCurve, tSpec.attachT);
      const limbTan = evalBezierTangent(limbCurve, tSpec.attachT);
      const baseDir = Math.atan2(limbTan.y, limbTan.x) + tSpec.angleOffset;
      // Blend direction vectors across the angle wrap so both sides drape equally.
      const dx = Math.cos(baseDir);
      const dy = Math.sin(baseDir);
      const dirRad = jitter(.11) + (kind === 'willow'
        ? Math.atan2(dy * .45 + .66, dx * .75)
        : Math.atan2(Math.min(dy, twigOrigin.y > 125 ? -.42 : 0), dx));
      const twigLen = tSpec.len * span * (kind === 'willow' ? 1.15 : kind === 'cypress' ? .34 : .72) + jitter(5);
      const twigTip: Vec2 = {
        x: clamp(twigOrigin.x + Math.cos(dirRad) * twigLen, 34, 326),
        y: clamp(twigOrigin.y + Math.sin(dirRad) * twigLen, 22, kind === 'olive' ? 162 : 198),
      };
      const perpX = -Math.sin(dirRad);
      const perpY = Math.cos(dirRad);
      const twigCurve: CubicBezier = {
        p0: twigOrigin,
        p1: {
          x: twigOrigin.x + Math.cos(dirRad) * twigLen * 0.36 + perpX * tSpec.curveBend * 0.5,
          y: twigOrigin.y + Math.sin(dirRad) * twigLen * 0.36 + perpY * tSpec.curveBend * 0.5,
        },
        p2: {
          x: twigOrigin.x + Math.cos(dirRad) * twigLen * 0.72 + perpX * tSpec.curveBend,
          y: twigOrigin.y + (twigTip.y - twigOrigin.y) * .72 + perpY * tSpec.curveBend,
        },
        p3: twigTip,
      };
      const limbRAtT = evalBranchRadius(tSpec.attachT, rStart, spec.rEnd, 0.85);
      const twigRStart = Math.min(rStart, clamp(limbRAtT * 0.74, 1.0, 2.2));
      const twigMid = evalBezier(twigCurve, 0.55);

      const twig: TreeBranchNode = {
        id: `${spec.id}-t${tIdx + 1}`,
        parentId: limb.id,
        depth: 2,
        layer: spec.layer,
        attachT: tSpec.attachT,
        pivotX: r1(twigOrigin.x),
        pivotY: r1(twigOrigin.y),
        tipX: r1(twigTip.x),
        tipY: r1(twigTip.y),
        midX: r1(twigMid.x),
        midY: r1(twigMid.y),
        rStart: r1(twigRStart),
        rEnd: 0.75,
        curve: twigCurve,
        path: buildTaperedBranchPath(twigCurve, twigRStart, 0.75, { steps: 9, taperPower: 0.85 }),
        highlightPath: '',
        swayDeg: 1.5,
        swayDuration: spec.swayDuration * 0.88,
        swayDelay: spec.swayDelay + tIdx * 0.35,
        flexDir: spec.flexDir,
        children: [],
      };

      limb.children.push(twig);
      allBranches.push(twig);
      branchMap.set(twig.id, twig);

      const sideA: 1 | -1 = tIdx % 2 === 0 ? 1 : -1;
      limbSlots.push(
        makeSlotOnBranch(twig, `${spec.prefix}${slotCounter++}`, 0.96, sideA, 0.24, 0.94, ((lIdx + tIdx) % 3) as 0 | 1 | 2),
        makeSlotOnBranch(twig, `${spec.prefix}${slotCounter++}`, 0.56, (sideA * -1) as 1 | -1, 0.74, 0.87, ((lIdx + tIdx + 2) % 3) as 0 | 1 | 2),
      );
    }
    if (maxTwigs) limbSlots.push(...limbSlots.splice(1, 1));
    slotsByLimb.push(limbSlots);
  }

  // Round-robin interleave slots across all 6 limbs so sparse & growing trees stay visually balanced.
  const slots: TreeSlot[] = [];
  const maxPerLimb = Math.max(...slotsByLimb.map((list) => list.length));
  for (let round = 0; round < maxPerLimb; round += 1) {
    // Rotate the starting limb so regular full/minimal patterns reach both sides.
    for (let i = 0; i < slotsByLimb.length; i++) {
      const list = slotsByLimb[(i + round) % slotsByLimb.length];
      if (list[round]) slots.push(list[round]);
    }
  }

  const crown = branchMap.get('b-back-crown');
  if (crown) {
    const topPt = evalBezier(crown.curve, 0.86);
    blossoms.push({ id: 'blossom-crown', branchId: crown.id, x: r1(topPt.x), y: r1(topPt.y), threshold: 30 });
  }

  return { hitsCrown: crownHitTest(kind, count), seed, trunk, branches: allBranches, branchMap, slots, blossoms };
}

const DEFAULT_SKELETON = buildTreeSkeleton('default');
export const TREE_SLOTS: readonly TreeSlot[] = DEFAULT_SKELETON.slots;

export function resolveLeafPlacements(
  items: readonly { date: string; type: 'full' | 'minimal' }[],
  leafSlots?: Record<string, string>,
  skeleton: TreeSkeleton = DEFAULT_SKELETON,
): PlacedLeaf[] {
  return resolveLeafPlacementsForSkeleton(items, skeleton, leafSlots);
}

export function getAvailableBuds(
  occupiedSlotIds: ReadonlySet<string>,
  maxBuds = 7,
  skeleton: TreeSkeleton = DEFAULT_SKELETON,
): TreeSlot[] {
  return getAvailableBudsForSkeleton(occupiedSlotIds, skeleton, maxBuds);
}
