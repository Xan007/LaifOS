import type { MotionBendDir, MotionBendHint, MotionPt, MotionView } from "../../schemas/training-motion.ts";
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

function normalizeVec(x: number, y: number): MotionPt {
  const len = Math.hypot(x, y);
  return len > 1e-4 ? [x / len, y / len] : [1, 0];
}

function lerpVec(a: MotionPt, b: MotionPt, t: number): MotionPt {
  return normalizeVec(lerp(a[0], b[0], t), lerp(a[1], b[1], t));
}

/** Resolves a semantic bend direction into a world-space unit preference vector. */
export function resolveSemanticVector(
  dir: MotionBendDir,
  view: MotionView,
  facing: 1 | -1,
  side: "N" | "F",
  limb: "arm" | "leg",
  root: MotionPt,
  center: MotionPt,
): MotionPt {
  switch (dir) {
    case "left": return [-1, 0];
    case "right": return [1, 0];
    case "up": return [0, -1];
    case "down": return [0, 1];
    case "forward": return view === "side" ? [facing, 0] : [0, 1];
    case "back": return view === "side" ? [-facing, 0] : [0, -1];
    case "out": {
      if (view === "front" || view === "back") {
        if (root[0] < center[0] - 0.5) return [-1, 0];
        if (root[0] > center[0] + 0.5) return [1, 0];
        return [side === "N" ? -1 : 1, 0];
      }
      return limb === "arm" ? normalizeVec(-facing, 0.25) : [facing, 0];
    }
    case "in": {
      const out = resolveSemanticVector("out", view, facing, side, limb, root, center);
      return [-out[0], -out[1]];
    }
  }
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

function dist(a: MotionPt, b: MotionPt): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Picks the better 2-bone IK branch using semantic direction preference and temporal continuity. */
export function pickTwoBoneSolution(params: {
  root: MotionPt;
  target: MotionPt;
  l1: number;
  l2: number;
  pinned: boolean;
  prefVec?: MotionPt;
  numericBend: 1 | -1;
  prevJoint?: MotionPt;
}): { joint: MotionPt; end: MotionPt } {
  const { root, target, l1, l2, pinned, prefVec, numericBend, prevJoint } = params;
  const solPlus = solve2Bone(root, target, l1, l2, 1, pinned);
  const solMinus = solve2Bone(root, target, l1, l2, -1, pinned);

  let preferred: { joint: MotionPt; end: MotionPt };
  let alternate: { joint: MotionPt; end: MotionPt };

  if (prefVec) {
    const midX = (root[0] + target[0]) * 0.5;
    const midY = (root[1] + target[1]) * 0.5;
    const scorePlus = (solPlus.joint[0] - midX) * prefVec[0] + (solPlus.joint[1] - midY) * prefVec[1];
    const scoreMinus = (solMinus.joint[0] - midX) * prefVec[0] + (solMinus.joint[1] - midY) * prefVec[1];
    if (Math.abs(scorePlus - scoreMinus) < 1.5 && prevJoint) {
      const plusCloser = dist(solPlus.joint, prevJoint) <= dist(solMinus.joint, prevJoint);
      preferred = plusCloser ? solPlus : solMinus;
      alternate = plusCloser ? solMinus : solPlus;
    } else if (scorePlus >= scoreMinus) {
      preferred = solPlus;
      alternate = solMinus;
    } else {
      preferred = solMinus;
      alternate = solPlus;
    }
  } else {
    preferred = numericBend === 1 ? solPlus : solMinus;
    alternate = numericBend === 1 ? solMinus : solPlus;
  }

  // Guard against sudden 180-degree flips when the target crosses the root axis.
  if (prevJoint && dist(solPlus.joint, solMinus.joint) >= 3.0) {
    const dPref = dist(preferred.joint, prevJoint);
    const dAlt = dist(alternate.joint, prevJoint);
    if (dPref > 8 && dAlt < dPref * 0.6) {
      return alternate;
    }
  }
  return preferred;
}

export function solveLimbContinuous(params: {
  rootA: MotionPt;
  rootB: MotionPt;
  rootNow: MotionPt;
  targetA: MotionPt;
  targetB: MotionPt;
  targetNow: MotionPt;
  l1A: number;
  l1B: number;
  l2A: number;
  l2B: number;
  hintA: MotionBendHint;
  hintB: MotionBendHint;
  fallbackSign: 1 | -1;
  pinned: boolean;
  explicitA?: MotionPt;
  explicitB?: MotionPt;
  t: number;
  straight?: boolean;
  view: MotionView;
  facing: 1 | -1;
  side: "N" | "F";
  limb: "arm" | "leg";
  centerA: MotionPt;
  centerB: MotionPt;
  seedJoint?: MotionPt;
}): { joint: MotionPt; end: MotionPt } {
  const {
    rootA, rootB, rootNow, targetA, targetB, targetNow,
    l1A, l1B, l2A, l2B, hintA, hintB, fallbackSign, pinned,
    explicitA, explicitB, t, straight, view, facing, side, limb,
    centerA, centerB, seedJoint,
  } = params;

  const l1 = lerp(l1A, l1B, t);
  const l2 = lerp(l2A, l2B, t);

  if (straight) return { joint: lerpPt(rootNow, targetNow, l1 / (l1 + l2)), end: targetNow };
  if (explicitA && explicitB) return { joint: lerpPt(explicitA, explicitB, t), end: targetNow };

  const numericA: 1 | -1 = typeof hintA === "number" ? hintA : typeof hintB === "number" ? hintB : fallbackSign;
  const numericB: 1 | -1 = typeof hintB === "number" ? hintB : typeof hintA === "number" ? hintA : fallbackSign;
  const vecA = typeof hintA === "string" ? resolveSemanticVector(hintA, view, facing, side, limb, rootA, centerA) : undefined;
  const vecB = typeof hintB === "string" ? resolveSemanticVector(hintB, view, facing, side, limb, rootB, centerB) : undefined;

  const resolveAt = (s: number, root: MotionPt, target: MotionPt, prevJoint?: MotionPt) => {
    const prefVec = vecA && vecB ? lerpVec(vecA, vecB, s) : (vecA ?? vecB);
    const numBend = s < 0.5 ? numericA : numericB;
    return pickTwoBoneSolution({
      root,
      target,
      l1: lerp(l1A, l1B, s),
      l2: lerp(l2A, l2B, s),
      pinned,
      prefVec,
      numericBend: numBend,
      prevJoint,
    });
  };

  let ik: { joint: MotionPt; end: MotionPt };
  if (t <= 0 && !seedJoint) {
    ik = resolveAt(0, rootNow, targetNow, undefined);
  } else {
    const steps = Math.max(1, Math.min(12, Math.ceil(t * 10)));
    let prevJoint = seedJoint;
    for (let i = 0; i < steps; i++) {
      const s = (t * i) / steps;
      const stepRoot = lerpPt(rootA, rootB, s);
      const stepTarget = pinned ? targetA : lerpPt(targetA, targetB, s);
      prevJoint = resolveAt(s, stepRoot, stepTarget, prevJoint).joint;
    }
    ik = resolveAt(t, rootNow, targetNow, prevJoint);
  }

  if (explicitA) return { joint: lerpPt(explicitA, ik.joint, t), end: ik.end };
  if (explicitB) return { joint: lerpPt(ik.joint, explicitB, t), end: ik.end };
  return ik;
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
