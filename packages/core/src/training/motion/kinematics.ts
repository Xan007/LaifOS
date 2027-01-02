import type {
  ExerciseMotionSpec,
  MotionBendHint,
  MotionPoseInput,
  MotionPt,
  MotionView,
  SwingLimb,
} from "../../schemas/training-motion.ts";
import { lerp, lerpPolar, lerpPt, solveLimbContinuous } from "./ik.ts";
import { solveHead, wrapAngle } from "./neck.ts";
import { evaluateHoldBreath, evaluateTempoWeight } from "./tempo.ts";

export { lerp, lerpPolar, lerpPt, pickTwoBoneSolution, resolveSemanticVector, softClampReach, solve2Bone } from "./ik.ts";

export const DEFAULT_ARM: readonly [number, number] = [16.5, 16];
export const DEFAULT_LEG: readonly [number, number] = [21.5, 21];
export const DEFAULT_FLOOR_Y = 136;

export interface SolvedPose {
  head: MotionPt;
  shoulderN: MotionPt;
  shoulderF: MotionPt;
  elbowN: MotionPt;
  elbowF: MotionPt;
  handN: MotionPt;
  handF: MotionPt;
  hipN: MotionPt;
  hipF: MotionPt;
  kneeN: MotionPt;
  kneeF: MotionPt;
  footN: MotionPt;
  footF: MotionPt;
  torsoMid: MotionPt;
  shoulderCenter: MotionPt;
  hipCenter: MotionPt;
  handsMid: MotionPt;
}

export interface MotionFrameMeta {
  headYaw: number;
  torsoTwist: number;
}

function isPinned(a: MotionPt, b: MotionPt): boolean {
  return Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4;
}

export function resolveSpecFloorY(spec: Pick<ExerciseMotionSpec, "props">): number | undefined {
  const floorProp = spec.props.find((p) => p.kind === "floor");
  return floorProp ? (floorProp.y ?? DEFAULT_FLOOR_Y) : undefined;
}

function isFrontalView(view: MotionView): boolean {
  return view === "front" || view === "back";
}

function resolveDefaults(pose: MotionPoseInput, view: MotionView) {
  const frontal = isFrontalView(view);
  const depthDx = frontal ? 0 : 4;
  const depthDy = frontal ? 0 : -2;
  return {
    hip: pose.hip,
    shoulder: pose.shoulder,
    handN: pose.handN,
    handF: pose.handF ?? ([pose.handN[0] + depthDx, pose.handN[1] + depthDy] as MotionPt),
    footN: pose.footN,
    footF: pose.footF ?? ([pose.footN[0] + depthDx, pose.footN[1] + depthDy] as MotionPt),
    elbowN: pose.elbowN,
    elbowF: pose.elbowF,
    kneeN: pose.kneeN,
    kneeF: pose.kneeF,
    shoulderN: pose.shoulderN,
    shoulderF: pose.shoulderF,
    hipN: pose.hipN,
    hipF: pose.hipF,
    armLen: pose.armLen ?? DEFAULT_ARM,
    legLen: pose.legLen ?? DEFAULT_LEG,
    shoulderHalfW: pose.shoulderHalfW ?? (frontal ? 9.5 : 0),
    hipHalfW: pose.hipHalfW ?? (frontal ? 5.5 : 0),
    torsoTwist: pose.torsoTwist ?? 0,
  };
}

function clampFloorPt(pt: MotionPt, floorY: number | undefined, pinned: boolean): MotionPt {
  if (floorY === undefined || pinned) return pt;
  return pt[1] > floorY ? [pt[0], floorY] : pt;
}

function resolveHintPair(
  poseA: MotionPoseInput,
  poseB: MotionPoseInput,
  dirKey: "elbowDirN" | "elbowDirF" | "kneeDirN" | "kneeDirF",
  bendKey: "elbowBendN" | "elbowBendF" | "kneeBendN" | "kneeBendF",
  mirrorDirKey: "elbowDirN" | "kneeDirN" | undefined,
  mirrorBendKey: "elbowBendN" | "kneeBendN" | undefined,
  fallback: 1 | -1,
): readonly [MotionBendHint, MotionBendHint] {
  const rawA = poseA[dirKey] ?? poseA[bendKey] ?? (mirrorDirKey ? poseA[mirrorDirKey] : undefined) ?? (mirrorBendKey ? poseA[mirrorBendKey] : undefined);
  const rawB = poseB[dirKey] ?? poseB[bendKey] ?? (mirrorDirKey ? poseB[mirrorDirKey] : undefined) ?? (mirrorBendKey ? poseB[mirrorBendKey] : undefined);
  const a: MotionBendHint = rawA ?? rawB ?? fallback;
  const b: MotionBendHint = rawB ?? rawA ?? fallback;
  return [a, b];
}

export interface SolvePoseOptions {
  swingLimbs?: readonly SwingLimb[];
  straightLegs?: boolean;
  facing?: 1 | -1;
  floorY?: number;
  dimFrontLegs?: boolean;
  seedPose?: SolvedPose;
}

function isSwingLimbArray(value: unknown): value is readonly SwingLimb[] {
  return Array.isArray(value);
}

export function solvePose(
  poseA: MotionPoseInput,
  poseB: MotionPoseInput,
  t: number,
  view: MotionView,
  options?: SolvePoseOptions | readonly SwingLimb[],
  legacyStraightLegs = false,
): SolvedPose {
  const opts: SolvePoseOptions = isSwingLimbArray(options)
    ? { swingLimbs: options, straightLegs: legacyStraightLegs }
    : (options ?? {});
  const frontal = isFrontalView(view);
  const a = resolveDefaults(poseA, view);
  const b = resolveDefaults(poseB, view);
  const swings = new Set(opts.swingLimbs ?? []);
  const straightLegs = opts.straightLegs ?? false;
  const facing = opts.facing ?? 1;
  const floorY = opts.floorY;

  const hipCenter = lerpPt(a.hip, b.hip, t);
  const lenA = Math.max(1, Math.hypot(a.shoulder[0] - a.hip[0], a.shoulder[1] - a.hip[1]));
  const lenB = Math.max(1, Math.hypot(b.shoulder[0] - b.hip[0], b.shoulder[1] - b.hip[1]));
  const angleA = Math.atan2(a.shoulder[1] - a.hip[1], a.shoulder[0] - a.hip[0]);
  const angleB = Math.atan2(b.shoulder[1] - b.hip[1], b.shoulder[0] - b.hip[0]);
  const torsoAngle = angleA + wrapAngle(angleB - angleA) * t;
  const torsoLen = lerp(lenA, lenB, t);
  const shoulderCenter: MotionPt = [
    hipCenter[0] + Math.cos(torsoAngle) * torsoLen,
    hipCenter[1] + Math.sin(torsoAngle) * torsoLen,
  ];

  const head = solveHead({
    poseA,
    poseB,
    t,
    hipCenter,
    shoulderCenter,
    view,
    facing,
    floorY,
    dimFrontLegs: opts.dimFrontLegs,
  });

  const twistA = a.torsoTwist;
  const twistB = b.torsoTwist;
  const twist = lerp(twistA, twistB, t);
  const shWA = a.shoulderHalfW * (frontal ? 1 - 0.22 * Math.abs(twistA) : 1);
  const shWB = b.shoulderHalfW * (frontal ? 1 - 0.22 * Math.abs(twistB) : 1);
  const shW = lerp(a.shoulderHalfW, b.shoulderHalfW, t) * (frontal ? 1 - 0.22 * Math.abs(twist) : 1);
  const hpW = lerp(a.hipHalfW, b.hipHalfW, t);

  const shNA: MotionPt = a.shoulderN ?? (frontal ? [a.shoulder[0] - shWA, a.shoulder[1]] : a.shoulder);
  const shNB: MotionPt = b.shoulderN ?? (frontal ? [b.shoulder[0] - shWB, b.shoulder[1]] : b.shoulder);
  const shFA: MotionPt = a.shoulderF ?? (frontal ? [a.shoulder[0] + shWA, a.shoulder[1]] : [a.shoulder[0] + 2, a.shoulder[1] - 1.5]);
  const shFB: MotionPt = b.shoulderF ?? (frontal ? [b.shoulder[0] + shWB, b.shoulder[1]] : [b.shoulder[0] + 2, b.shoulder[1] - 1.5]);

  const shoulderN: MotionPt = a.shoulderN && b.shoulderN
    ? [
        shoulderCenter[0] + lerp(a.shoulderN[0] - a.shoulder[0], b.shoulderN[0] - b.shoulder[0], t),
        shoulderCenter[1] + lerp(a.shoulderN[1] - a.shoulder[1], b.shoulderN[1] - b.shoulder[1], t),
      ]
    : frontal
      ? [shoulderCenter[0] - shW, shoulderCenter[1]]
      : shoulderCenter;
  const shoulderF: MotionPt = a.shoulderF && b.shoulderF
    ? [
        shoulderCenter[0] + lerp(a.shoulderF[0] - a.shoulder[0], b.shoulderF[0] - b.shoulder[0], t),
        shoulderCenter[1] + lerp(a.shoulderF[1] - a.shoulder[1], b.shoulderF[1] - b.shoulder[1], t),
      ]
    : frontal
      ? [shoulderCenter[0] + shW, shoulderCenter[1]]
      : [shoulderCenter[0] + 2, shoulderCenter[1] - 1.5];

  const hipNA: MotionPt = a.hipN ?? (frontal ? [a.hip[0] - a.hipHalfW, a.hip[1]] : a.hip);
  const hipNB: MotionPt = b.hipN ?? (frontal ? [b.hip[0] - b.hipHalfW, b.hip[1]] : b.hip);
  const hipFA: MotionPt = a.hipF ?? (frontal ? [a.hip[0] + a.hipHalfW, a.hip[1]] : [a.hip[0] + 2, a.hip[1] - 1]);
  const hipFB: MotionPt = b.hipF ?? (frontal ? [b.hip[0] + b.hipHalfW, b.hip[1]] : [b.hip[0] + 2, b.hip[1] - 1]);

  const hipN: MotionPt = a.hipN && b.hipN
    ? lerpPt(a.hipN, b.hipN, t)
    : frontal ? [hipCenter[0] - hpW, hipCenter[1]] : hipCenter;
  const hipF: MotionPt = a.hipF && b.hipF
    ? lerpPt(a.hipF, b.hipF, t)
    : frontal ? [hipCenter[0] + hpW, hipCenter[1]] : [hipCenter[0] + 2, hipCenter[1] - 1];

  const pinHandN = isPinned(a.handN, b.handN);
  const pinHandF = isPinned(a.handF, b.handF);
  const pinFootN = isPinned(a.footN, b.footN);
  const pinFootF = isPinned(a.footF, b.footF);

  const pickTarget = (pin: boolean, limb: SwingLimb, rA: MotionPt, pA: MotionPt, rB: MotionPt, pB: MotionPt, rNow: MotionPt): MotionPt =>
    clampFloorPt(pin ? pA : swings.has(limb) ? lerpPolar(rA, pA, rB, pB, rNow, t) : lerpPt(pA, pB, t), floorY, pin);

  const targetHandN = pickTarget(pinHandN, "handN", shNA, a.handN, shNB, b.handN, shoulderN);
  const targetHandF = pickTarget(pinHandF, "handF", shFA, a.handF, shFB, b.handF, shoulderF);
  const targetFootN = pickTarget(pinFootN, "footN", hipNA, a.footN, hipNB, b.footN, hipN);
  const targetFootF = pickTarget(pinFootF, "footF", hipFA, a.footF, hipFB, b.footF, hipF);

  const [elbowHintNA, elbowHintNB] = resolveHintPair(poseA, poseB, "elbowDirN", "elbowBendN", undefined, undefined, 1);
  const [elbowHintFA, elbowHintFB] = resolveHintPair(poseA, poseB, "elbowDirF", "elbowBendF", "elbowDirN", "elbowBendN", 1);
  const [kneeHintNA, kneeHintNB] = resolveHintPair(poseA, poseB, "kneeDirN", "kneeBendN", undefined, undefined, -1);
  const [kneeHintFA, kneeHintFB] = resolveHintPair(poseA, poseB, "kneeDirF", "kneeBendF", "kneeDirN", "kneeBendN", -1);

  const seed = opts.seedPose;
  const armN = solveLimbContinuous({
    rootA: shNA, rootB: shNB, rootNow: shoulderN,
    targetA: a.handN, targetB: b.handN, targetNow: targetHandN,
    l1A: a.armLen[0], l1B: b.armLen[0], l2A: a.armLen[1], l2B: b.armLen[1],
    hintA: elbowHintNA, hintB: elbowHintNB, fallbackSign: 1, pinned: pinHandN,
    explicitA: a.elbowN, explicitB: b.elbowN, t, view, facing, side: "N", limb: "arm",
    centerA: a.shoulder, centerB: b.shoulder, seedJoint: seed?.elbowN,
  });
  const armF = solveLimbContinuous({
    rootA: shFA, rootB: shFB, rootNow: shoulderF,
    targetA: a.handF, targetB: b.handF, targetNow: targetHandF,
    l1A: a.armLen[0], l1B: b.armLen[0], l2A: a.armLen[1], l2B: b.armLen[1],
    hintA: elbowHintFA, hintB: elbowHintFB, fallbackSign: 1, pinned: pinHandF,
    explicitA: a.elbowF, explicitB: b.elbowF, t, view, facing, side: "F", limb: "arm",
    centerA: a.shoulder, centerB: b.shoulder, seedJoint: seed?.elbowF,
  });
  const legN = solveLimbContinuous({
    rootA: hipNA, rootB: hipNB, rootNow: hipN,
    targetA: a.footN, targetB: b.footN, targetNow: targetFootN,
    l1A: a.legLen[0], l1B: b.legLen[0], l2A: a.legLen[1], l2B: b.legLen[1],
    hintA: kneeHintNA, hintB: kneeHintNB, fallbackSign: -1, pinned: pinFootN,
    explicitA: a.kneeN, explicitB: b.kneeN, t, straight: straightLegs, view, facing, side: "N", limb: "leg",
    centerA: a.hip, centerB: b.hip, seedJoint: seed?.kneeN,
  });
  const legF = solveLimbContinuous({
    rootA: hipFA, rootB: hipFB, rootNow: hipF,
    targetA: a.footF, targetB: b.footF, targetNow: targetFootF,
    l1A: a.legLen[0], l1B: b.legLen[0], l2A: a.legLen[1], l2B: b.legLen[1],
    hintA: kneeHintFA, hintB: kneeHintFB, fallbackSign: -1, pinned: pinFootF,
    explicitA: a.kneeF, explicitB: b.kneeF, t, straight: straightLegs, view, facing, side: "F", limb: "leg",
    centerA: a.hip, centerB: b.hip, seedJoint: seed?.kneeF,
  });

  return {
    head,
    shoulderN,
    shoulderF,
    elbowN: armN.joint,
    elbowF: armF.joint,
    handN: armN.end,
    handF: armF.end,
    hipN,
    hipF,
    kneeN: legN.joint,
    kneeF: legF.joint,
    footN: legN.end,
    footF: legF.end,
    torsoMid: lerpPt(hipCenter, shoulderCenter, 0.5),
    shoulderCenter,
    hipCenter,
    handsMid: lerpPt(armN.end, armF.end, 0.5),
  };
}

type EvalSpec = Pick<
  ExerciseMotionSpec,
  "view" | "tempo" | "start" | "mid" | "peak" | "alt" | "swingLimbs" | "straightLegs" | "facing" | "props" | "dimFrontLegs"
>;

interface MotionSegment {
  poseA: MotionPoseInput;
  poseB: MotionPoseInput;
  t: number;
  seedFrom?: { poseA: MotionPoseInput; poseB: MotionPoseInput };
}

function resolveMotionSegment(spec: EvalSpec, normalizedTime: number): MotionSegment {
  const effectiveTempo = spec.tempo === "alternate" && !spec.alt ? "rep" : spec.tempo;
  if (effectiveTempo === "cycle") {
    const waypoints: MotionPoseInput[] = [spec.start, ...(spec.mid ? [spec.mid] : []), spec.peak, ...(spec.alt ? [spec.alt] : [])];
    const n = waypoints.length;
    const p = ((normalizedTime % 1) + 1) % 1;
    const scaled = p * n;
    const idx = Math.floor(scaled) % n;
    const nextIdx = (idx + 1) % n;
    const prevIdx = (idx - 1 + n) % n;
    return {
      poseA: waypoints[idx]!,
      poseB: waypoints[nextIdx]!,
      t: scaled - Math.floor(scaled),
      seedFrom: idx > 0 ? { poseA: waypoints[prevIdx]!, poseB: waypoints[idx]! } : undefined,
    };
  }

  const w = evaluateTempoWeight(effectiveTempo, normalizedTime);
  if (effectiveTempo === "alternate" && spec.alt && w < 0) {
    return { poseA: spec.start, poseB: spec.alt, t: -w };
  }

  const clampedW = Math.max(0, w);
  if (spec.mid && effectiveTempo !== "hold") {
    if (clampedW <= 0.5) {
      return { poseA: spec.start, poseB: spec.mid, t: clampedW * 2 };
    }
    return {
      poseA: spec.mid,
      poseB: spec.peak,
      t: (clampedW - 0.5) * 2,
      seedFrom: { poseA: spec.start, poseB: spec.mid },
    };
  }

  if (effectiveTempo === "hold") {
    const stillTorso =
      Math.hypot(spec.start.shoulder[0] - spec.peak.shoulder[0], spec.start.shoulder[1] - spec.peak.shoulder[1]) < 0.2 &&
      Math.hypot(spec.start.hip[0] - spec.peak.hip[0], spec.start.hip[1] - spec.peak.hip[1]) < 0.2;
    if (stillTorso) {
      const tdx = spec.start.shoulder[0] - spec.start.hip[0];
      const tdy = spec.start.shoulder[1] - spec.start.hip[1];
      const tLen = Math.max(1, Math.hypot(tdx, tdy));
      const shift = evaluateHoldBreath(normalizedTime) * 0.4;
      const breathedPeak: MotionPoseInput = {
        ...spec.peak,
        shoulder: [spec.peak.shoulder[0] + (-tdy / tLen) * shift, spec.peak.shoulder[1] + (tdx / tLen) * shift],
      };
      return { poseA: spec.start, poseB: breathedPeak, t: 1 };
    }
  }

  return { poseA: spec.start, poseB: spec.peak, t: clampedW };
}

export function evaluateMotionFrame(spec: EvalSpec, normalizedTime: number): SolvedPose {
  const seg = resolveMotionSegment(spec, normalizedTime);
  const opts: SolvePoseOptions = {
    swingLimbs: spec.swingLimbs,
    straightLegs: spec.straightLegs,
    facing: spec.facing ?? 1,
    floorY: resolveSpecFloorY(spec),
    dimFrontLegs: spec.dimFrontLegs,
  };
  if (seg.seedFrom) {
    const seedPose = solvePose(seg.seedFrom.poseA, seg.seedFrom.poseB, 1, spec.view, opts);
    return solvePose(seg.poseA, seg.poseB, seg.t, spec.view, { ...opts, seedPose });
  }
  return solvePose(seg.poseA, seg.poseB, seg.t, spec.view, opts);
}

/** Evaluates non-positional frame metadata (headYaw, torsoTwist) keeping SolvedPose purely MotionPt. */
export function evaluateMotionMeta(spec: EvalSpec, normalizedTime: number): MotionFrameMeta {
  const seg = resolveMotionSegment(spec, normalizedTime);
  const defaultYaw = spec.view === "side" ? (spec.facing ?? 1) : 0;
  return {
    headYaw: lerp(seg.poseA.headYaw ?? defaultYaw, seg.poseB.headYaw ?? defaultYaw, seg.t),
    torsoTwist: lerp(seg.poseA.torsoTwist ?? 0, seg.poseB.torsoTwist ?? 0, seg.t),
  };
}
