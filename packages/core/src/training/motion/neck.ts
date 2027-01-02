import type { MotionPoseInput, MotionPt, MotionView } from "../../schemas/training-motion.ts";

export const NECK_LENGTH = 10.6;
export const MIN_NECK_LENGTH = 8.4;
export const MAX_NECK_LENGTH = 11.8;
export const HEAD_RADIUS = 6.2;
export const MAX_CERVICAL_FLEX_DEG = 34;
export const MAX_CERVICAL_EXT_DEG = 28;
const MAX_LEGACY_ANGLE_RAD = (34 * Math.PI) / 180;
const DEG_TO_RAD = Math.PI / 180;

export function wrapAngle(rad: number): number {
  let a = rad;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

function softClampRange(value: number, min: number, max: number): number {
  if (value > max) {
    const knee = max * 0.8;
    const span = max - knee;
    return knee + span * Math.tanh((value - knee) / Math.max(1e-4, span));
  }
  if (value < min) {
    const knee = min * 0.8;
    const span = Math.abs(min - knee);
    return knee - span * Math.tanh((knee - value) / Math.max(1e-4, span));
  }
  return value;
}

function softClampSymmetric(rad: number, limit: number): number {
  const knee = limit * 0.72;
  const abs = Math.abs(rad);
  if (abs <= knee) return rad;
  const span = limit - knee;
  const clamped = knee + span * Math.tanh((abs - knee) / Math.max(1e-4, span));
  return Math.sign(rad) * clamped;
}

function extractPoseNeckPolar(
  pose: MotionPoseInput,
  view: MotionView,
  facing: 1 | -1,
): { relAngle: number; length: number; hasExplicit: boolean } {
  const tdx = pose.shoulder[0] - pose.hip[0];
  const tdy = pose.shoulder[1] - pose.hip[1];
  const torsoLen = Math.max(1, Math.hypot(tdx, tdy));
  const torsoAngle = Math.atan2(tdy, tdx);

  if (pose.neckTilt !== undefined) {
    const tiltRad = pose.neckTilt * DEG_TO_RAD * (view === "side" ? facing : 1);
    return { relAngle: tiltRad, length: NECK_LENGTH, hasExplicit: true };
  }

  if (pose.head) {
    const vx = pose.head[0] - pose.shoulder[0];
    const vy = pose.head[1] - pose.shoulder[1];
    const length = Math.hypot(vx, vy);
    if (length < 0.01) return { relAngle: 0, length: NECK_LENGTH, hasExplicit: true };
    const relAngle = wrapAngle(Math.atan2(vy, vx) - torsoAngle);
    return { relAngle, length, hasExplicit: true };
  }

  if (pose.headOffset) {
    const ux = tdx / torsoLen;
    const uy = tdy / torsoLen;
    const vx = ux * NECK_LENGTH + pose.headOffset[0];
    const vy = uy * NECK_LENGTH + pose.headOffset[1];
    const length = Math.hypot(vx, vy);
    if (length < 0.01) return { relAngle: 0, length: NECK_LENGTH, hasExplicit: true };
    const relAngle = wrapAngle(Math.atan2(vy, vx) - torsoAngle);
    return { relAngle, length, hasExplicit: true };
  }

  return { relAngle: 0, length: NECK_LENGTH, hasExplicit: false };
}

/** Measures raw authored neck geometry (before biomechanical clamping) for validator diagnostics. */
export function measureAuthoredNeck(
  pose: MotionPoseInput,
  view: MotionView,
  facing: 1 | -1,
): { length: number; relAngleDeg: number; explicit: boolean } {
  const polar = extractPoseNeckPolar(pose, view, facing);
  return {
    length: polar.length,
    relAngleDeg: (polar.relAngle * 180) / Math.PI,
    explicit: polar.hasExplicit,
  };
}

/**
 * Solves anatomically coherent head position along the real hip->shoulder spine vector:
 * - Neutral spine by default at fixed NECK_LENGTH (10.6).
 * - Interpolates head offsets/tilt in torso-local polar coordinates so torso rotation never telescopes the neck.
 * - Soft-clamps cervical flexion/extension and neck length into a healthy anatomical range.
 * - Guards against head floor penetration (e.g. supine bridges) by resting the head cleanly on floorY.
 */
export function solveHead(params: {
  poseA: MotionPoseInput;
  poseB: MotionPoseInput;
  t: number;
  hipCenter: MotionPt;
  shoulderCenter: MotionPt;
  view: MotionView;
  facing: 1 | -1;
  floorY?: number;
  dimFrontLegs?: boolean;
}): MotionPt {
  const { poseA, poseB, t, hipCenter, shoulderCenter, view, facing, floorY, dimFrontLegs } = params;
  const torsoAngle = Math.atan2(
    shoulderCenter[1] - hipCenter[1],
    shoulderCenter[0] - hipCenter[0],
  );

  const a = extractPoseNeckPolar(poseA, view, facing);
  const b = extractPoseNeckPolar(poseB, view, facing);

  const dAngle = wrapAngle(b.relAngle - a.relAngle);
  let relAngle = a.relAngle + dAngle * t;
  let length = a.length + (b.length - a.length) * t;

  if (!dimFrontLegs) {
    if (poseA.neckTilt !== undefined || poseB.neckTilt !== undefined) {
      const signed = view === "side" ? relAngle * facing : relAngle;
      const clampedSigned = softClampRange(
        signed,
        -MAX_CERVICAL_EXT_DEG * DEG_TO_RAD,
        MAX_CERVICAL_FLEX_DEG * DEG_TO_RAD,
      );
      relAngle = view === "side" ? clampedSigned * facing : clampedSigned;
      length = NECK_LENGTH;
    } else if (a.hasExplicit || b.hasExplicit) {
      relAngle = softClampSymmetric(relAngle, MAX_LEGACY_ANGLE_RAD);
      length = Math.max(MIN_NECK_LENGTH, Math.min(MAX_NECK_LENGTH, length));
    } else {
      relAngle = 0;
      length = NECK_LENGTH;
    }
  } else {
    length = Math.max(MIN_NECK_LENGTH, Math.min(13.5, length));
  }

  const worldAngle = torsoAngle + relAngle;
  let hx = shoulderCenter[0] + Math.cos(worldAngle) * length;
  let hy = shoulderCenter[1] + Math.sin(worldAngle) * length;

  // Prevent head from sinking below the floor during supine lifts (e.g. glute bridge).
  if (floorY !== undefined) {
    const maxHeadY = floorY - HEAD_RADIUS;
    if (hy > maxHeadY && shoulderCenter[1] <= floorY + 1) {
      const clampedDy = Math.max(-length, Math.min(length, maxHeadY - shoulderCenter[1]));
      const dirX = Math.cos(worldAngle) >= 0 ? 1 : -1;
      const dx = dirX * Math.sqrt(Math.max(0, length * length - clampedDy * clampedDy));
      hx = shoulderCenter[0] + dx;
      hy = shoulderCenter[1] + clampedDy;
    }
  }

  return [hx, hy];
}
