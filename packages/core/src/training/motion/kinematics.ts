import type {
  ExerciseMotionSpec,
  MotionPoseInput,
  MotionPt,
  MotionView,
  SwingLimb,
} from "../../schemas/training-motion.ts";
import { lerp, lerpPolar, lerpPt, solveLimbWithOptionalPin } from "./ik.ts";
import { solveHead, wrapAngle } from "./neck.ts";
import { evaluateHoldBreath, evaluateTempoWeight } from "./tempo.ts";

export { lerp, lerpPolar, lerpPt, softClampReach, solve2Bone } from "./ik.ts";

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
}

function isPinned(a: MotionPt, b: MotionPt): boolean {
  return Math.abs(a[0] - b[0]) < 1e-4 && Math.abs(a[1] - b[1]) < 1e-4;
}

export function resolveSpecFloorY(spec: Pick<ExerciseMotionSpec, "props">): number | undefined {
  const floorProp = spec.props.find((p) => p.kind === "floor");
  return floorProp ? (floorProp.y ?? DEFAULT_FLOOR_Y) : undefined;
}

function resolveDefaults(pose: MotionPoseInput, view: MotionView) {
  const depthDx = view === "side" ? 4 : 0;
  const depthDy = view === "side" ? -2 : 0;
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
    shoulderHalfW: pose.shoulderHalfW ?? (view === "front" ? 9.5 : 0),
    hipHalfW: pose.hipHalfW ?? (view === "front" ? 5.5 : 0),
  };
}

function clampFloorPt(pt: MotionPt, floorY: number | undefined, pinned: boolean): MotionPt {
  if (floorY === undefined || pinned) return pt;
  return pt[1] > floorY ? [pt[0], floorY] : pt;
}

export interface SolvePoseOptions {
  swingLimbs?: readonly SwingLimb[];
  straightLegs?: boolean;
  facing?: 1 | -1;
  floorY?: number;
  dimFrontLegs?: boolean;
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

  const shW = lerp(a.shoulderHalfW, b.shoulderHalfW, t);
  const hpW = lerp(a.hipHalfW, b.hipHalfW, t);

  const shNA: MotionPt = a.shoulderN ?? (view === "front" ? [a.shoulder[0] - a.shoulderHalfW, a.shoulder[1]] : a.shoulder);
  const shNB: MotionPt = b.shoulderN ?? (view === "front" ? [b.shoulder[0] - b.shoulderHalfW, b.shoulder[1]] : b.shoulder);
  const shFA: MotionPt = a.shoulderF ?? (view === "front" ? [a.shoulder[0] + a.shoulderHalfW, a.shoulder[1]] : [a.shoulder[0] + 2, a.shoulder[1] - 1.5]);
  const shFB: MotionPt = b.shoulderF ?? (view === "front" ? [b.shoulder[0] + b.shoulderHalfW, b.shoulder[1]] : [b.shoulder[0] + 2, b.shoulder[1] - 1.5]);

  const shoulderN: MotionPt = a.shoulderN && b.shoulderN
    ? [
        shoulderCenter[0] + lerp(a.shoulderN[0] - a.shoulder[0], b.shoulderN[0] - b.shoulder[0], t),
        shoulderCenter[1] + lerp(a.shoulderN[1] - a.shoulder[1], b.shoulderN[1] - b.shoulder[1], t),
      ]
    : view === "front"
      ? [shoulderCenter[0] - shW, shoulderCenter[1]]
      : shoulderCenter;
  const shoulderF: MotionPt = a.shoulderF && b.shoulderF
    ? [
        shoulderCenter[0] + lerp(a.shoulderF[0] - a.shoulder[0], b.shoulderF[0] - b.shoulder[0], t),
        shoulderCenter[1] + lerp(a.shoulderF[1] - a.shoulder[1], b.shoulderF[1] - b.shoulder[1], t),
      ]
    : view === "front"
      ? [shoulderCenter[0] + shW, shoulderCenter[1]]
      : [shoulderCenter[0] + 2, shoulderCenter[1] - 1.5];

  const hipNA: MotionPt = a.hipN ?? (view === "front" ? [a.hip[0] - a.hipHalfW, a.hip[1]] : a.hip);
  const hipNB: MotionPt = b.hipN ?? (view === "front" ? [b.hip[0] - b.hipHalfW, b.hip[1]] : b.hip);
  const hipFA: MotionPt = a.hipF ?? (view === "front" ? [a.hip[0] + a.hipHalfW, a.hip[1]] : [a.hip[0] + 2, a.hip[1] - 1]);
  const hipFB: MotionPt = b.hipF ?? (view === "front" ? [b.hip[0] + b.hipHalfW, b.hip[1]] : [b.hip[0] + 2, b.hip[1] - 1]);

  const hipN: MotionPt = a.hipN && b.hipN
    ? lerpPt(a.hipN, b.hipN, t)
    : view === "front" ? [hipCenter[0] - hpW, hipCenter[1]] : hipCenter;
  const hipF: MotionPt = a.hipF && b.hipF
    ? lerpPt(a.hipF, b.hipF, t)
    : view === "front" ? [hipCenter[0] + hpW, hipCenter[1]] : [hipCenter[0] + 2, hipCenter[1] - 1];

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

  const arm1 = lerp(a.armLen[0], b.armLen[0], t);
  const arm2 = lerp(a.armLen[1], b.armLen[1], t);
  const leg1 = lerp(a.legLen[0], b.legLen[0], t);
  const leg2 = lerp(a.legLen[1], b.legLen[1], t);

  const elbowBendN = poseB.elbowBendN ?? poseA.elbowBendN ?? 1;
  const elbowBendF = poseB.elbowBendF ?? poseB.elbowBendN ?? poseA.elbowBendF ?? poseA.elbowBendN ?? 1;
  const kneeBendN = poseB.kneeBendN ?? poseA.kneeBendN ?? -1;
  const kneeBendF = poseB.kneeBendF ?? poseB.kneeBendN ?? poseA.kneeBendF ?? poseA.kneeBendN ?? -1;

  const armN = solveLimbWithOptionalPin({ root: shoulderN, target: targetHandN, l1: arm1, l2: arm2, bend: elbowBendN, pinned: pinHandN, explicitA: a.elbowN, explicitB: b.elbowN, t });
  const armF = solveLimbWithOptionalPin({ root: shoulderF, target: targetHandF, l1: arm1, l2: arm2, bend: elbowBendF, pinned: pinHandF, explicitA: a.elbowF, explicitB: b.elbowF, t });
  const legN = solveLimbWithOptionalPin({ root: hipN, target: targetFootN, l1: leg1, l2: leg2, bend: kneeBendN, pinned: pinFootN, explicitA: a.kneeN, explicitB: b.kneeN, t, straight: straightLegs });
  const legF = solveLimbWithOptionalPin({ root: hipF, target: targetFootF, l1: leg1, l2: leg2, bend: kneeBendF, pinned: pinFootF, explicitA: a.kneeF, explicitB: b.kneeF, t, straight: straightLegs });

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
  };
}

export function evaluateMotionFrame(
  spec: Pick<
    ExerciseMotionSpec,
    "view" | "tempo" | "start" | "peak" | "alt" | "swingLimbs" | "straightLegs" | "facing" | "props" | "dimFrontLegs"
  >,
  normalizedTime: number,
): SolvedPose {
  const effectiveTempo = spec.tempo === "alternate" && !spec.alt ? "rep" : spec.tempo;
  const w = evaluateTempoWeight(effectiveTempo, normalizedTime);
  const opts: SolvePoseOptions = {
    swingLimbs: spec.swingLimbs,
    straightLegs: spec.straightLegs,
    facing: spec.facing ?? 1,
    floorY: resolveSpecFloorY(spec),
    dimFrontLegs: spec.dimFrontLegs,
  };
  if (spec.tempo === "alternate" && spec.alt && w < 0) {
    return solvePose(spec.start, spec.alt, -w, spec.view, opts);
  }
  if (spec.tempo === "hold") {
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
      return solvePose(spec.start, breathedPeak, 1, spec.view, opts);
    }
  }
  return solvePose(spec.start, spec.peak, Math.max(0, w), spec.view, opts);
}
