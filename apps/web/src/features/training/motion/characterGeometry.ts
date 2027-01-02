import { footPose } from './footPose';
import type { ExerciseMotionSpec, MotionFrameMeta, Pt, SolvedPose } from './types';

export interface ResolvedLimbLayers {
  armN: 'front' | 'back';
  armF: 'front' | 'back';
  legN: 'front' | 'back';
  legF: 'front' | 'back';
}

export interface HeadPartsGeometry {
  eyeL: { cx: number; rx: number; opacity: number };
  eyeR: { cx: number; rx: number; opacity: number };
  earL: { cx: number; rx: number };
  earR: { cx: number; rx: number };
  hairShiftX: number;
}

export function angle(a: Pt, b: Pt): number {
  return (Math.atan2(a[0] - b[0], b[1] - a[1]) * 180) / Math.PI;
}

export function segment(a: Pt, b: Pt, length = 20): string {
  const scale = Math.hypot(b[0] - a[0], b[1] - a[1]) / length;
  return `translate(${a}) rotate(${angle(a, b)}) scale(1 ${scale})`;
}

export function resolveLimbLayers(spec: ExerciseMotionSpec): ResolvedLimbLayers {
  const base: ResolvedLimbLayers =
    spec.view === 'front'
      ? { legF: 'back', legN: 'back', armF: 'front', armN: 'front' }
      : spec.view === 'back'
        ? { legF: 'back', legN: 'back', armF: 'back', armN: 'back' }
        : { legF: 'back', armF: 'back', legN: 'front', armN: 'front' };
  return {
    armN: spec.limbLayers?.armN ?? base.armN,
    armF: spec.limbLayers?.armF ?? base.armF,
    legN: spec.limbLayers?.legN ?? base.legN,
    legF: spec.limbLayers?.legF ?? base.legF,
  };
}

export function computeHeadParts(meta: MotionFrameMeta): HeadPartsGeometry {
  const yaw = Math.max(-1, Math.min(1, meta.headYaw));
  const absYaw = Math.abs(yaw);
  const shift = yaw * 3.1;
  const eyeGap = 2.65 * (1 - absYaw * 0.28);
  const eyeLOp = yaw > 0.68 ? Math.max(0, 1 - (yaw - 0.68) / 0.32) : 1;
  const eyeROp = yaw < -0.68 ? Math.max(0, 1 - (-yaw - 0.68) / 0.32) : 1;
  return {
    eyeL: { cx: shift - eyeGap, rx: Math.max(0.25, 0.78 * (1 - Math.max(0, yaw) * 0.45)), opacity: eyeLOp },
    eyeR: { cx: shift + eyeGap, rx: Math.max(0.25, 0.78 * (1 - Math.max(0, -yaw) * 0.45)), opacity: eyeROp },
    earL: { cx: -5.9 + yaw * 1.1, rx: Math.max(0.7, 1.45 * (1 - Math.max(0, -yaw) * 0.35)) },
    earR: { cx: 5.9 + yaw * 1.1, rx: Math.max(0.7, 1.45 * (1 - Math.max(0, yaw) * 0.35)) },
    hairShiftX: yaw * 1.25,
  };
}

export function computeCharacterTransforms(p: SolvedPose, spec: ExerciseMotionSpec, meta: MotionFrameMeta) {
  const frontal = spec.view === 'front' || spec.view === 'back';
  const facing = spec.facing ?? (spec.id === 'ex-band-row' ? -1 : 1);
  const shoeMarker = ({ contact, ankle }: ReturnType<typeof footPose>) =>
    `translate(${ankle[0] * 0.7 + contact[0] * 0.3} ${ankle[1] * 0.7 + contact[1] * 0.3})`;
  const near = footPose(spec, p, 'N');
  const far = footPose(spec, p, 'F');
  const shoePose = ({ ankle, tilt }: typeof near) =>
    `translate(${ankle}) rotate(${tilt}) scale(${frontal ? 1 : facing} 1)`;

  const shSpan = Math.hypot(p.shoulderF[0] - p.shoulderN[0], p.shoulderF[1] - p.shoulderN[1]);
  const torsoScaleX = frontal ? Math.max(0.85, Math.min(1.85, shSpan / 12)) : 1;
  const twist = Math.max(-1, Math.min(1, meta.torsoTwist));
  const torsoShadeShift = frontal ? twist * 3.8 : 0;

  return {
    torso: spec.dimFrontLegs
      ? `matrix(1 0 ${(p.hipCenter[0] - p.shoulderCenter[0]) / 30} ${(p.hipCenter[1] - p.shoulderCenter[1]) / 30} ${p.shoulderCenter.join(' ')})`
      : segment(p.shoulderCenter, p.hipCenter, 30),
    torsoShirt: frontal ? `scale(${torsoScaleX.toFixed(3)} 1)` : '',
    torsoShade: frontal ? `translate(${torsoShadeShift.toFixed(2)} 0)` : '',
    neck: segment(p.shoulderCenter, p.head),
    head: frontal
      ? `translate(${p.head}) rotate(${angle(p.head, p.shoulderCenter)})`
      : `translate(${p.head}) rotate(${angle(p.head, p.shoulderCenter)}) scale(${facing} 1)`,
    thighN: segment(p.hipN, p.kneeN),
    thighF: segment(p.hipF, p.kneeF),
    shinN: segment(p.kneeN, near.ankle),
    shinF: segment(p.kneeF, far.ankle),
    shoeN: shoePose(near),
    shoeF: shoePose(far),
    armN: segment(p.shoulderN, p.elbowN),
    armF: segment(p.shoulderF, p.elbowF),
    forearmN: segment(p.elbowN, p.handN),
    forearmF: segment(p.elbowF, p.handF),
    handN: `translate(${p.handN})`,
    handF: `translate(${p.handF})`,
    footN: shoeMarker(near),
    footF: shoeMarker(far),
    elbowN: `translate(${p.elbowN})`,
    kneeN: `translate(${p.kneeN})`,
  };
}
