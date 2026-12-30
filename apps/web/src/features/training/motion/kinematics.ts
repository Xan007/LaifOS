import type { ExerciseMotionSpec, MotionTempo, PoseInput, Pt, SolvedPose, SwingLimb } from './types';

export const DEFAULT_ARM: readonly [number, number] = [16.5, 16];
export const DEFAULT_LEG: readonly [number, number] = [21.5, 21];

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function lerpPt(a: Pt, b: Pt, t: number): Pt {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
}

/** Polar arc interpolation around a root joint so swinging limbs never shrink across a chord. */
function lerpPolar(rootA: Pt, ptA: Pt, rootB: Pt, ptB: Pt, rootNow: Pt, t: number): Pt {
  const a1 = Math.atan2(ptA[1] - rootA[1], ptA[0] - rootA[0]);
  const a2 = Math.atan2(ptB[1] - rootB[1], ptB[0] - rootB[0]);
  let da = a2 - a1;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  const r1 = Math.hypot(ptA[0] - rootA[0], ptA[1] - rootA[1]);
  const r2 = Math.hypot(ptB[0] - rootB[0], ptB[1] - rootB[1]);
  const a = a1 + da * t;
  const r = lerp(r1, r2, t);
  return [rootNow[0] + Math.cos(a) * r, rootNow[1] + Math.sin(a) * r];
}

/** Two-bone IK with a soft lockout and optional fixed contact in projection. */
export function solve2Bone(
  root: Pt,
  target: Pt,
  l1: number,
  l2: number,
  bend: 1 | -1,
  pinned = false,
): { joint: Pt; end: Pt } {
  const dx = target[0] - root[0];
  const dy = target[1] - root[1];
  const rawDist = Math.hypot(dx, dy);
  const maxReach = l1 + l2;
  const baseAngle = Math.atan2(dy, dx);

  if (rawDist >= maxReach) {
    if (pinned) return { joint: lerpPt(root, target, l1 / maxReach), end: target };
    const ux = rawDist > 0.001 ? dx / rawDist : 1;
    const uy = rawDist > 0.001 ? dy / rawDist : 0;
    return {
      joint: [root[0] + ux * l1, root[1] + uy * l1],
      end: [root[0] + ux * maxReach, root[1] + uy * maxReach],
    };
  }

  const minDist = Math.abs(l1 - l2) + 0.5;
  const dist = Math.max(minDist, rawDist);
  const cosAngle = Math.max(
    -1,
    Math.min(1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist)),
  );
  // Ease the last fraction of extension instead of snapping a bent joint straight.
  const offset = Math.acos(cosAngle) * bend * Math.min(1, Math.sqrt(Math.max(0, maxReach - dist)));

  return {
    joint: [
      root[0] + Math.cos(baseAngle + offset) * l1,
      root[1] + Math.sin(baseAngle + offset) * l1,
    ],
    end: target,
  };
}

function fixed(a: Pt, b: Pt) {
  return a[0] === b[0] && a[1] === b[1];
}

function easeStroke(t: number): number {
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
}

export function evaluateTempoWeight(tempo: MotionTempo, u: number): number {
  const p = ((u % 1) + 1) % 1;

  if (tempo === 'hold') {
    return 0.5 - 0.5 * Math.cos(p * Math.PI * 2);
  }

  if (tempo === 'eccentric') {
    if (p < 0.14) return easeStroke(p / 0.14);
    if (p < 0.24) return 1;
    if (p < 0.88) return 1 - easeStroke((p - 0.24) / 0.64);
    return 0;
  }

  if (tempo === 'alternate') {
    if (p < 0.06) return 0;
    if (p < 0.24) return easeStroke((p - 0.06) / 0.18);
    if (p < 0.30) return 1;
    if (p < 0.48) return 1 - easeStroke((p - 0.30) / 0.18);
    if (p < 0.56) return 0;
    if (p < 0.74) return -easeStroke((p - 0.56) / 0.18);
    if (p < 0.80) return -1;
    if (p < 0.96) return -(1 - easeStroke((p - 0.80) / 0.16));
    return 0;
  }

  if (p < 0.08) return 0;
  if (p < 0.46) return easeStroke((p - 0.08) / 0.38);
  if (p < 0.58) return 1;
  if (p < 0.94) return 1 - easeStroke((p - 0.58) / 0.36);
  return 0;
}

function resolveDefaults(pose: PoseInput, view: 'side' | 'front') {
  const depthDx = view === 'side' ? 4 : 0;
  const depthDy = view === 'side' ? -2 : 0;
  return {
    hip: pose.hip,
    shoulder: pose.shoulder,
    head: pose.head,
    headOffset: pose.headOffset,
    handN: pose.handN,
    handF: pose.handF ?? ([pose.handN[0] + depthDx, pose.handN[1] + depthDy] as Pt),
    footN: pose.footN,
    footF: pose.footF ?? ([pose.footN[0] + depthDx, pose.footN[1] + depthDy] as Pt),
    elbowN: pose.elbowN,
    elbowF: pose.elbowF,
    kneeN: pose.kneeN,
    kneeF: pose.kneeF,
    shoulderN: pose.shoulderN,
    shoulderF: pose.shoulderF,
    hipN: pose.hipN,
    hipF: pose.hipF,
    elbowBendN: pose.elbowBendN ?? (1 as const),
    elbowBendF: pose.elbowBendF ?? pose.elbowBendN ?? (1 as const),
    kneeBendN: pose.kneeBendN ?? (-1 as const),
    kneeBendF: pose.kneeBendF ?? pose.kneeBendN ?? (-1 as const),
    armLen: pose.armLen ?? DEFAULT_ARM,
    legLen: pose.legLen ?? DEFAULT_LEG,
    shoulderHalfW: pose.shoulderHalfW ?? (view === 'front' ? 9.5 : 0),
    hipHalfW: pose.hipHalfW ?? (view === 'front' ? 5.5 : 0),
  };
}

function deriveHead(hip: Pt, shoulder: Pt, explicit?: Pt, offset?: Pt): Pt {
  if (explicit) return explicit;
  const dx = shoulder[0] - hip[0];
  const dy = shoulder[1] - hip[1];
  const len = Math.max(1, Math.hypot(dx, dy));
  const ux = dx / len;
  const uy = dy / len;
  const ox = offset?.[0] ?? 0;
  const oy = offset?.[1] ?? 0;
  return [shoulder[0] + ux * 10.6 + ox, shoulder[1] + uy * 10.6 + oy];
}

export function solvePose(
  poseA: PoseInput,
  poseB: PoseInput,
  t: number,
  view: 'side' | 'front',
  swingLimbs?: readonly SwingLimb[],
  straightLegs = false,
): SolvedPose {
  const a = resolveDefaults(poseA, view);
  const b = resolveDefaults(poseB, view);
  const swings = new Set(swingLimbs ?? []);

  const hipCenter = lerpPt(a.hip, b.hip, t);
  const rawShoulder = lerpPt(a.shoulder, b.shoulder, t);

  const lenA = Math.hypot(a.shoulder[0] - a.hip[0], a.shoulder[1] - a.hip[1]);
  const lenB = Math.hypot(b.shoulder[0] - b.hip[0], b.shoulder[1] - b.hip[1]);
  const targetTorsoLen = lerp(lenA, lenB, t);
  const tdx = rawShoulder[0] - hipCenter[0];
  const tdy = rawShoulder[1] - hipCenter[1];
  const rawLen = Math.max(1, Math.hypot(tdx, tdy));
  const shoulderCenter: Pt = [
    hipCenter[0] + (tdx / rawLen) * targetTorsoLen,
    hipCenter[1] + (tdy / rawLen) * targetTorsoLen,
  ];

  const headA = deriveHead(a.hip, a.shoulder, a.head, a.headOffset);
  const headB = deriveHead(b.hip, b.shoulder, b.head, b.headOffset);
  const head = a.head || b.head
    ? lerpPt(headA, headB, t)
    : deriveHead(hipCenter, shoulderCenter, undefined, [
        lerp(a.headOffset?.[0] ?? 0, b.headOffset?.[0] ?? 0, t),
        lerp(a.headOffset?.[1] ?? 0, b.headOffset?.[1] ?? 0, t),
      ]);

  const shW = lerp(a.shoulderHalfW, b.shoulderHalfW, t);
  const hpW = lerp(a.hipHalfW, b.hipHalfW, t);

  const shNA: Pt = a.shoulderN ?? (view === 'front' ? [a.shoulder[0] - a.shoulderHalfW, a.shoulder[1]] : a.shoulder);
  const shNB: Pt = b.shoulderN ?? (view === 'front' ? [b.shoulder[0] - b.shoulderHalfW, b.shoulder[1]] : b.shoulder);
  const shFA: Pt = a.shoulderF ?? (view === 'front' ? [a.shoulder[0] + a.shoulderHalfW, a.shoulder[1]] : [a.shoulder[0] + 2, a.shoulder[1] - 1.5]);
  const shFB: Pt = b.shoulderF ?? (view === 'front' ? [b.shoulder[0] + b.shoulderHalfW, b.shoulder[1]] : [b.shoulder[0] + 2, b.shoulder[1] - 1.5]);

  const shoulderN: Pt = a.shoulderN && b.shoulderN
    ? lerpPt(a.shoulderN, b.shoulderN, t)
    : view === 'front'
      ? [shoulderCenter[0] - shW, shoulderCenter[1]]
      : shoulderCenter;
  const shoulderF: Pt = a.shoulderF && b.shoulderF
    ? lerpPt(a.shoulderF, b.shoulderF, t)
    : view === 'front'
      ? [shoulderCenter[0] + shW, shoulderCenter[1]]
      : [shoulderCenter[0] + 2, shoulderCenter[1] - 1.5];

  const hipNA: Pt = a.hipN ?? (view === 'front' ? [a.hip[0] - a.hipHalfW, a.hip[1]] : a.hip);
  const hipNB: Pt = b.hipN ?? (view === 'front' ? [b.hip[0] - b.hipHalfW, b.hip[1]] : b.hip);
  const hipFA: Pt = a.hipF ?? (view === 'front' ? [a.hip[0] + a.hipHalfW, a.hip[1]] : [a.hip[0] + 2, a.hip[1] - 1]);
  const hipFB: Pt = b.hipF ?? (view === 'front' ? [b.hip[0] + b.hipHalfW, b.hip[1]] : [b.hip[0] + 2, b.hip[1] - 1]);

  const hipN: Pt = a.hipN && b.hipN
    ? lerpPt(a.hipN, b.hipN, t)
    : view === 'front'
      ? [hipCenter[0] - hpW, hipCenter[1]]
      : hipCenter;
  const hipF: Pt = a.hipF && b.hipF
    ? lerpPt(a.hipF, b.hipF, t)
    : view === 'front'
      ? [hipCenter[0] + hpW, hipCenter[1]]
      : [hipCenter[0] + 2, hipCenter[1] - 1];

  const targetHandN = swings.has('handN')
    ? lerpPolar(shNA, a.handN, shNB, b.handN, shoulderN, t)
    : lerpPt(a.handN, b.handN, t);
  const targetHandF = swings.has('handF')
    ? lerpPolar(shFA, a.handF, shFB, b.handF, shoulderF, t)
    : lerpPt(a.handF, b.handF, t);
  const targetFootN = swings.has('footN')
    ? lerpPolar(hipNA, a.footN, hipNB, b.footN, hipN, t)
    : lerpPt(a.footN, b.footN, t);
  const targetFootF = swings.has('footF')
    ? lerpPolar(hipFA, a.footF, hipFB, b.footF, hipF, t)
    : lerpPt(a.footF, b.footF, t);

  const arm1 = lerp(a.armLen[0], b.armLen[0], t);
  const arm2 = lerp(a.armLen[1], b.armLen[1], t);
  const leg1 = lerp(a.legLen[0], b.legLen[0], t);
  const leg2 = lerp(a.legLen[1], b.legLen[1], t);

  const armNSolved = a.elbowN && b.elbowN
    ? { joint: lerpPt(a.elbowN, b.elbowN, t), end: targetHandN }
    : solve2Bone(shoulderN, targetHandN, arm1, arm2, b.elbowBendN, fixed(a.handN, b.handN));
  const armFSolved = a.elbowF && b.elbowF
    ? { joint: lerpPt(a.elbowF, b.elbowF, t), end: targetHandF }
    : solve2Bone(shoulderF, targetHandF, arm1, arm2, b.elbowBendF, fixed(a.handF, b.handF));
  const legNSolved = straightLegs
    ? { joint: lerpPt(hipN, targetFootN, leg1 / (leg1 + leg2)), end: targetFootN }
    : a.kneeN && b.kneeN
    ? { joint: lerpPt(a.kneeN, b.kneeN, t), end: targetFootN }
    : solve2Bone(hipN, targetFootN, leg1, leg2, b.kneeBendN, fixed(a.footN, b.footN));
  const legFSolved = straightLegs
    ? { joint: lerpPt(hipF, targetFootF, leg1 / (leg1 + leg2)), end: targetFootF }
    : a.kneeF && b.kneeF
    ? { joint: lerpPt(a.kneeF, b.kneeF, t), end: targetFootF }
    : solve2Bone(hipF, targetFootF, leg1, leg2, b.kneeBendF, fixed(a.footF, b.footF));

  return {
    head,
    shoulderN,
    shoulderF,
    elbowN: armNSolved.joint,
    elbowF: armFSolved.joint,
    handN: armNSolved.end,
    handF: armFSolved.end,
    hipN,
    hipF,
    kneeN: legNSolved.joint,
    kneeF: legFSolved.joint,
    footN: legNSolved.end,
    footF: legFSolved.end,
    torsoMid: lerpPt(hipCenter, shoulderCenter, 0.5),
    shoulderCenter,
    hipCenter,
  };
}

export function evaluateMotionFrame(spec: ExerciseMotionSpec, normalizedTime: number): SolvedPose {
  const w = evaluateTempoWeight(spec.tempo, normalizedTime);
  if (spec.tempo === 'alternate' && spec.alt && w < 0) {
    return solvePose(spec.start, spec.alt, -w, spec.view, spec.swingLimbs, spec.straightLegs);
  }
  return solvePose(spec.start, spec.peak, Math.max(0, w), spec.view, spec.swingLimbs, spec.straightLegs);
}
