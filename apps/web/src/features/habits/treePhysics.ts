import { clamp, pointToSegmentClosest, type Vec2 } from './treeMath';
import type { PlacedLeaf, TreeBranchNode, TreeSkeleton } from './treeSpecs';

export interface BranchSpringNode {
  id: string;
  parentId: string | null;
  depth: 0 | 1 | 2;
  pivotX: number;
  pivotY: number;
  tipX: number;
  tipY: number;
  angle: number;
  angularVelocity: number;
  stiffness: number;
  damping: number;
  maxAngle: number;
  influenceRadius: number;
  pointerWeight: number;
}

export interface LeafSpringNode {
  date: string;
  branchId: string;
  x: number;
  y: number;
  dirX: number;
  dirY: number;
  angle: number;
  angularVelocity: number;
  stiffness: number;
  damping: number;
  maxAngle: number;
}

const DEPTH_TUNING = {
  0: { stiffness: 102, damping: 14, maxAngle: 3.2, radius: 52, weight: 0.08 },
  1: { stiffness: 66, damping: 8.2, maxAngle: 6, radius: 66, weight: 0.72 },
  2: { stiffness: 52, damping: 6.4, maxAngle: 9, radius: 54, weight: 1.24 },
} as const;

const ANGLE_EPSILON = 0.025;
const VELOCITY_EPSILON = 0.06;

function createBranchSpring(branch: TreeBranchNode): BranchSpringNode {
  const cfg = DEPTH_TUNING[branch.depth];
  return {
    id: branch.id,
    parentId: branch.parentId,
    depth: branch.depth,
    pivotX: branch.pivotX,
    pivotY: branch.pivotY,
    tipX: branch.tipX,
    tipY: branch.tipY,
    angle: 0,
    angularVelocity: 0,
    stiffness: cfg.stiffness,
    damping: cfg.damping,
    maxAngle: cfg.maxAngle,
    influenceRadius: cfg.radius,
    pointerWeight: cfg.weight,
  };
}

function createLeafSpring(leaf: PlacedLeaf): LeafSpringNode {
  const rad = ((leaf.slot.angle - 90) * Math.PI) / 180;
  return {
    date: leaf.date,
    branchId: leaf.slot.branchId,
    x: leaf.slot.x,
    y: leaf.slot.y,
    dirX: Math.cos(rad),
    dirY: Math.sin(rad),
    angle: 0,
    angularVelocity: 0,
    stiffness: 88,
    damping: 6.8,
    maxAngle: 20,
  };
}

function integrateSpring(node: { angle: number; angularVelocity: number; stiffness: number; damping: number; maxAngle: number }, dt: number, bounce: number): boolean {
  const acc = -node.stiffness * node.angle - node.damping * node.angularVelocity;
  node.angularVelocity += acc * dt;
  node.angle += node.angularVelocity * dt;
  if (node.angle > node.maxAngle) {
    node.angle = node.maxAngle;
    if (node.angularVelocity > 0) node.angularVelocity *= -bounce;
  } else if (node.angle < -node.maxAngle) {
    node.angle = -node.maxAngle;
    if (node.angularVelocity < 0) node.angularVelocity *= -bounce;
  }
  if (Math.abs(node.angle) > ANGLE_EPSILON || Math.abs(node.angularVelocity) > VELOCITY_EPSILON) return true;
  node.angle = 0;
  node.angularVelocity = 0;
  return false;
}

export class TreePhysicsEngine {
  readonly branches: BranchSpringNode[];
  readonly branchMap: Map<string, BranchSpringNode>;
  leaves: LeafSpringNode[];
  leafMap: Map<string, LeafSpringNode>;
  private reducedMotion: boolean;
  private awake = false;
  private readonly hitsCrown: TreeSkeleton['hitsCrown'];
  private readonly trunk: BranchSpringNode;

  constructor(skeleton: TreeSkeleton, placedLeaves: readonly PlacedLeaf[] = [], options: { reducedMotion?: boolean } = {}) {
    this.reducedMotion = Boolean(options.reducedMotion);
    this.branches = skeleton.branches.map(createBranchSpring);
    this.branchMap = new Map(this.branches.map((b) => [b.id, b]));
    this.trunk = this.branchMap.get(skeleton.trunk.id)!;
    this.hitsCrown = skeleton.hitsCrown;
    this.leaves = placedLeaves.map(createLeafSpring);
    this.leafMap = new Map(this.leaves.map((l) => [l.date, l]));
  }

  setReducedMotion(reduced: boolean): void {
    this.reducedMotion = reduced;
    if (reduced) this.reset();
  }

  syncLeaves(placedLeaves: readonly PlacedLeaf[]): void {
    const next: LeafSpringNode[] = [];
    const nextMap = new Map<string, LeafSpringNode>();
    for (const leaf of placedLeaves) {
      const existing = this.leafMap.get(leaf.date);
      if (existing && existing.branchId === leaf.slot.branchId) {
        existing.x = leaf.slot.x;
        existing.y = leaf.slot.y;
        const rad = ((leaf.slot.angle - 90) * Math.PI) / 180;
        existing.dirX = Math.cos(rad);
        existing.dirY = Math.sin(rad);
        next.push(existing);
        nextMap.set(leaf.date, existing);
      } else {
        const created = createLeafSpring(leaf);
        next.push(created);
        nextMap.set(leaf.date, created);
      }
    }
    this.leaves = next;
    this.leafMap = nextMap;
  }

  isAwake(): boolean {
    return this.awake;
  }

  reset(): void {
    for (const b of this.branches) { b.angle = 0; b.angularVelocity = 0; }
    for (const l of this.leaves) { l.angle = 0; l.angularVelocity = 0; }
    this.awake = false;
  }

  /** Applies tactile canopy push via radial parting + velocity drag projected with 2D torque (r x F). */
  applyPointerMove(svgX: number, svgY: number, vx = 0, vy = 0): boolean {
    if (this.reducedMotion) return false;
    const pointer: Vec2 = { x: svgX, y: svgY };
    const cvx = clamp(vx, -520, 520);
    const cvy = clamp(vy, -520, 520);
    const speed = Math.hypot(cvx, cvy);
    let touched = false;

    // The painted canopy and articulated branches share this ground pivot.
    if (this.hitsCrown(svgX, svgY)) {
      const side = (svgX - this.trunk.pivotX) / 150;
      const drag = cvx + cvy * side;
      const push = Math.abs(drag) > 12 ? drag * .08 : -side * 12;
      this.trunk.angularVelocity = clamp(this.trunk.angularVelocity + push, -44, 44);
      touched = true;
    }

    for (const node of this.branches) {
      const hit = pointToSegmentClosest(pointer, { x: node.pivotX, y: node.pivotY }, { x: node.tipX, y: node.tipY });
      if (hit.dist >= node.influenceRadius) continue;

      const falloff = Math.pow(1 - hit.dist / node.influenceRadius, 2);
      const leverX = hit.point.x - node.pivotX;
      const leverY = hit.point.y - node.pivotY;
      const leverLen = Math.hypot(leverX, leverY);
      if (leverLen < 4) continue;

      const awayX = hit.point.x - svgX;
      const awayY = hit.point.y - svgY;
      const awayLen = Math.hypot(awayX, awayY) || 1;
      const radialGain = 26 + Math.min(speed * 0.14, 40);
      const forceX = (awayX / awayLen) * radialGain + cvx * 0.24;
      const forceY = (awayY / awayLen) * radialGain + cvy * 0.24;
      const torque = (leverX * forceY - leverY * forceX) / (leverLen + 14);
      const deltaVel = torque * falloff * node.pointerWeight * 0.65;
      if (Math.abs(deltaVel) > 0.05) {
        node.angularVelocity = clamp(node.angularVelocity + deltaVel, -165, 165);
        touched = true;
      }
    }

    for (const leaf of this.leaves) {
      const dx = leaf.x - svgX;
      const dy = leaf.y - svgY;
      const dist = Math.hypot(dx, dy);
      if (dist >= 46) continue;
      const falloff = Math.pow(1 - dist / 46, 2);
      const awayLen = dist || 1;
      const forceX = (dx / awayLen) * 32 + cvx * 0.28;
      const forceY = (dy / awayLen) * 32 + cvy * 0.28;
      const deltaVel = (leaf.dirX * forceY - leaf.dirY * forceX) * falloff * 1.15;
      if (Math.abs(deltaVel) > 0.08) {
        leaf.angularVelocity = clamp(leaf.angularVelocity + deltaVel, -240, 240);
        touched = true;
      }
    }

    if (touched) this.awake = true;
    return touched;
  }

  /** Applies an elastic bounce impulse to a specific branch and softly propagates to neighbors. */
  applyBranchImpulse(branchId: string, impulseDegPerSec: number): boolean {
    if (this.reducedMotion) return false;
    const target = this.branchMap.get(branchId);
    if (!target) return false;
    target.angularVelocity = clamp(target.angularVelocity + impulseDegPerSec, -170, 170);
    if (target !== this.trunk) {
      this.trunk.angularVelocity = clamp(this.trunk.angularVelocity + impulseDegPerSec * .36, -44, 44);
    }
    if (target.parentId) {
      const parent = this.branchMap.get(target.parentId);
      if (parent && parent.depth > 0) {
        parent.angularVelocity = clamp(parent.angularVelocity + impulseDegPerSec * 0.35, -140, 140);
      }
    }
    for (const node of this.branches) {
      if (node.parentId === branchId) {
        node.angularVelocity = clamp(node.angularVelocity + impulseDegPerSec * 0.5, -170, 170);
      }
    }
    this.awake = true;
    return true;
  }

  /** Advances the damped spring system by dt seconds. Returns true if DOM transforms need flushing. */
  step(dtSeconds: number): boolean {
    if (this.reducedMotion || !this.awake) return false;
    const dt = clamp(dtSeconds, 0.001, 0.033);
    let anyActive = false;
    for (const node of this.branches) if (integrateSpring(node, dt, 0.25)) anyActive = true;
    for (const leaf of this.leaves) if (integrateSpring(leaf, dt, 0.2)) anyActive = true;
    if (!anyActive) this.awake = false;
    return true;
  }

  getBranchAngle(branchId: string): number { return this.branchMap.get(branchId)?.angle ?? 0; }
  getLeafAngle(date: string): number { return this.leafMap.get(date)?.angle ?? 0; }
}

export function createTreePhysics(
  skeleton: TreeSkeleton,
  placedLeaves: readonly PlacedLeaf[] = [],
  options: { reducedMotion?: boolean } = {},
): TreePhysicsEngine {
  return new TreePhysicsEngine(skeleton, placedLeaves, options);
}
