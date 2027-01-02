import type { MotionPt } from "../../schemas/training-motion.ts";
import { wrapAngle } from "./neck.ts";

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpPt(a: MotionPt, b: MotionPt, t: number): MotionPt {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
}

/** Polar arc interpolation around a root joint so swinging limbs never shrink across a chord. */
export function lerpPolar(
  rootA: MotionPt,
  ptA: MotionPt,
  rootB: MotionPt,
  ptB: MotionPt,
  rootNow: MotionPt,
  t: number,
): MotionPt {
  const a1 = Math.atan2(ptA[1] - rootA[1], ptA[0] - rootA[0]);
  const a2 = Math.atan2(ptB[1] - rootB[1], ptB[0] - rootB[0]);
  const da = wrapAngle(a2 - a1);
  const r1 = Math.hypot(ptA[0] - rootA[0], ptA[1] - rootA[1]);
  const r2 = Math.hypot(ptB[0] - rootB[0], ptB[1] - rootB[1]);
  const a = a1 + da * t;
  const r = lerp(r1, r2, t);
  return [rootNow[0] + Math.cos(a) * r, rootNow[1] + Math.sin(a) * r];
}

/** C1-continuous exponential soft-clamp near full extension to eliminate 2-bone IK popping. */
export function softClampReach(rawDist: number, maxReach: number): number {
  const softStart = maxReach * 0.955;
  const hardCap = maxReach * 0.9992;
  if (rawDist <= softStart) return rawDist;
  const span = hardCap - softStart;
  return softStart + span * (1 - Math.exp(-(rawDist - softStart) / span));
}

/**
 * Analytic two-bone IK with C1 exponential soft-clamping near full extension (eliminates elbow/knee pop)
 * and exact contact pinning when an endpoint stays fixed across start and peak.
 */
export function solve2Bone(
  root: MotionPt,
  target: MotionPt,
  l1: number,
  l2: number,
  bend: 1 | -1,
  pinned = false,
): { joint: MotionPt; end: MotionPt } {
  const dx = target[0] - root[0];
  const dy = target[1] - root[1];
  const rawDist = Math.hypot(dx, dy);
  const maxReach = l1 + l2;
  const baseAngle = Math.atan2(dy, dx);
  const ux = rawDist > 1e-4 ? dx / rawDist : 1;
  const uy = rawDist > 1e-4 ? dy / rawDist : 0;

  const minDist = Math.abs(l1 - l2) + 0.5;
  const effectiveDist = Math.max(minDist, softClampReach(rawDist, maxReach));
  const cosAngle = Math.max(
    -1,
    Math.min(1, (l1 * l1 + effectiveDist * effectiveDist - l2 * l2) / (2 * l1 * effectiveDist)),
  );
  // Smoothly relax the residual bend angle as rawDist approaches full reach to avoid any snap.
  const remain = Math.max(0, maxReach - effectiveDist);
  const softGain = Math.min(1, Math.sqrt(remain / Math.max(0.25, maxReach * 0.03)));
  const offset = Math.acos(cosAngle) * bend * softGain;
  const jointLen = pinned && rawDist > maxReach ? rawDist * (l1 / maxReach) : l1;

  const joint: MotionPt = [
    root[0] + Math.cos(baseAngle + offset) * jointLen,
    root[1] + Math.sin(baseAngle + offset) * jointLen,
  ];
  const end: MotionPt = pinned
    ? target
    : rawDist <= maxReach * 0.955
      ? target
      : [root[0] + ux * effectiveDist, root[1] + uy * effectiveDist];

  return { joint, end };
}

export function solveLimbWithOptionalPin(params: {
  root: MotionPt;
  target: MotionPt;
  l1: number;
  l2: number;
  bend: 1 | -1;
  pinned: boolean;
  explicitA?: MotionPt;
  explicitB?: MotionPt;
  t: number;
  straight?: boolean;
}): { joint: MotionPt; end: MotionPt } {
  const { root, target, l1, l2, bend, pinned, explicitA, explicitB, t, straight } = params;
  if (straight) return { joint: lerpPt(root, target, l1 / (l1 + l2)), end: target };
  if (explicitA && explicitB) return { joint: lerpPt(explicitA, explicitB, t), end: target };
  const ik = solve2Bone(root, target, l1, l2, bend, pinned);
  if (explicitA) return { joint: lerpPt(explicitA, ik.joint, t), end: ik.end };
  if (explicitB) return { joint: lerpPt(ik.joint, explicitB, t), end: ik.end };
  return ik;
}
