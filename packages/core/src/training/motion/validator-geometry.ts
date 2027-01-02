import type { ExerciseMotionSpec, MotionPoseInput, MotionPt } from "../../schemas/training-motion.ts";
import { solvePose, type SolvedPose } from "./kinematics.ts";
import { HEAD_RADIUS, wrapAngle } from "./neck.ts";
import { distPt, type MotionDiagnostic } from "./validator-checks.ts";

export interface ResolvedJointSummary {
  pt: readonly [number, number];
  tag: string;
}

export interface ResolvedKeyframeSummary {
  label: "start" | "mid" | "peak" | "alt";
  t: number;
  head: readonly [number, number];
  elbowN: ResolvedJointSummary;
  elbowF: ResolvedJointSummary;
  kneeN: ResolvedJointSummary;
  kneeF: ResolvedJointSummary;
}

const r1 = (n: number): number => Number(n.toFixed(1));
const rPt = (pt: MotionPt): readonly [number, number] => [r1(pt[0]), r1(pt[1])];

function isFrontal(view: ExerciseMotionSpec["view"]): boolean {
  return view === "front" || view === "back";
}

function isUprightTorso(solved: SolvedPose): boolean {
  const dx = Math.abs(solved.shoulderCenter[0] - solved.hipCenter[0]);
  const dy = Math.abs(solved.shoulderCenter[1] - solved.hipCenter[1]);
  return dy >= dx * 0.7 && solved.shoulderN[0] < solved.shoulderF[0] - 2;
}

function pointToSegmentDist(p: MotionPt, a: MotionPt, b: MotionPt): number {
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const lenSq = vx * vx + vy * vy;
  if (lenSq < 1e-6) return distPt(p, a);
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / lenSq));
  return Math.hypot(p[0] - (a[0] + vx * t), p[1] - (a[1] + vy * t));
}

function classifyJoint(
  spec: ExerciseMotionSpec,
  joint: MotionPt,
  root: MotionPt,
  otherJoint: MotionPt,
  side: "N" | "F",
): string {
  if (isFrontal(spec.view)) {
    const crossed = side === "N" ? joint[0] > otherJoint[0] - 1 : joint[0] < otherJoint[0] + 1;
    if (crossed) return "crossed-in";
    const dx = joint[0] - root[0];
    if (side === "N") {
      if (dx < -3) return "left-out";
      if (dx > 3.5) return "inward";
    } else {
      if (dx > 3) return "right-out";
      if (dx < -3.5) return "inward";
    }
    return "aligned";
  }

  const facing = spec.facing ?? 1;
  const dx = (joint[0] - root[0]) * facing;
  const dy = joint[1] - root[1];
  const horiz = dx > 3 ? "forward" : dx < -3 ? "back" : "aligned";
  if (dy < -6) return `${horiz}-up`;
  if (dy > 6) return `${horiz}-down`;
  return horiz;
}

/** Detects sudden 180-degree IK flips / popping (>14px relative jump or >55 deg swing in dt=0.1). */
export function checkIkContinuity(
  spec: ExerciseMotionSpec,
  floorY: number,
  issues: MotionDiagnostic[],
): void {
  const opts = {
    swingLimbs: spec.swingLimbs,
    straightLegs: spec.straightLegs,
    facing: spec.facing ?? 1,
    floorY,
    dimFrontLegs: spec.dimFrontLegs,
  };

  const segments: Array<{ label: string; a: MotionPoseInput; b: MotionPoseInput }> = [];
  if (spec.tempo === "cycle") {
    const wp: MotionPoseInput[] = [spec.start, ...(spec.mid ? [spec.mid] : []), spec.peak, ...(spec.alt ? [spec.alt] : [])];
    for (let i = 0; i < wp.length; i++) {
      segments.push({ label: `cycle[${i}]`, a: wp[i]!, b: wp[(i + 1) % wp.length]! });
    }
  } else {
    if (spec.mid && spec.tempo !== "hold") {
      segments.push({ label: "start→mid", a: spec.start, b: spec.mid });
      segments.push({ label: "mid→peak", a: spec.mid, b: spec.peak });
    } else {
      segments.push({ label: "start→peak", a: spec.start, b: spec.peak });
    }
    if (spec.tempo === "alternate" && spec.alt) {
      segments.push({ label: "start→alt", a: spec.start, b: spec.alt });
    }
  }

  const reported = new Set<string>();
  const joints: ReadonlyArray<readonly [keyof SolvedPose & ("elbowN" | "elbowF" | "kneeN" | "kneeF"), keyof SolvedPose & ("shoulderN" | "shoulderF" | "hipN" | "hipF")]> = [
    ["elbowN", "shoulderN"],
    ["elbowF", "shoulderF"],
    ["kneeN", "hipN"],
    ["kneeF", "hipF"],
  ];

  let segSeed: SolvedPose | undefined;
  for (const seg of segments) {
    let prev: SolvedPose | null = null;
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const cur = solvePose(seg.a, seg.b, u, spec.view, segSeed ? { ...opts, seedPose: segSeed } : opts);
      if (prev) {
        for (const [jointKey, rootKey] of joints) {
          if (reported.has(jointKey)) continue;
          const prevRel: MotionPt = [prev[jointKey][0] - prev[rootKey][0], prev[jointKey][1] - prev[rootKey][1]];
          const curRel: MotionPt = [cur[jointKey][0] - cur[rootKey][0], cur[jointKey][1] - cur[rootKey][1]];
          const jumpPx = distPt(prevRel, curRel);
          const a1 = Math.atan2(prevRel[1], prevRel[0]);
          const a2 = Math.atan2(curRel[1], curRel[0]);
          const angleDeg = (Math.abs(wrapAngle(a2 - a1)) * 180) / Math.PI;
          if (jumpPx > 14 || angleDeg > 55) {
            reported.add(jointKey);
            issues.push({
              severity: "error",
              code: "IK_JOINT_FLIP",
              frame: u,
              message: `Salto brusco IK en ${jointKey} durante ${seg.label} en t=${u.toFixed(1)} (${jumpPx.toFixed(1)}px, ${angleDeg.toFixed(0)}°).`,
              suggestion: `Usa dirección semántica (${jointKey.startsWith("elbow") ? "elbowDirN/elbowDirF" : "kneeDirN/kneeDirF"}: 'out' | 'down' | 'back' | 'forward') o añade una pose intermedia 'mid'.`,
            });
          }
        }
      }
      prev = cur;
    }
    if (prev && (spec.tempo === "cycle" || (spec.mid && seg.label === "start→mid"))) {
      segSeed = prev;
    } else {
      segSeed = undefined;
    }
  }
}

/** Detects inverted/crossed elbows or valgus knees in upright front/back views. */
export function checkFrontLimbInversion(
  spec: ExerciseMotionSpec,
  solved: SolvedPose,
  frame: number,
  reported: Set<string>,
  issues: MotionDiagnostic[],
): void {
  if (!isFrontal(spec.view) || !isUprightTorso(solved)) return;

  const elbowNCrossed = solved.handN[0] <= solved.shoulderN[0] + 2 && solved.elbowN[0] > solved.shoulderN[0] + 4;
  const elbowFCrossed = solved.handF[0] >= solved.shoulderF[0] - 2 && solved.elbowF[0] < solved.shoulderF[0] - 4;
  const bothElbowsIn =
    (solved.elbowN[0] > solved.elbowF[0] - 2 && solved.handN[0] <= solved.handF[0] + 2) ||
    (solved.elbowN[0] > solved.shoulderN[0] + 4 && solved.elbowF[0] < solved.shoulderF[0] - 4);

  if ((elbowNCrossed || bothElbowsIn) && !reported.has("elbowN")) {
    reported.add("elbowN");
    issues.push({
      severity: "error",
      code: "FRONT_LIMB_INVERTED",
      frame,
      message: `elbowN quedó invertido hacia el centro en t=${frame.toFixed(1)} (elbowN.x=${solved.elbowN[0].toFixed(1)} > shoulderN.x=${solved.shoulderN[0].toFixed(1)}).`,
      suggestion: "Usa elbowDirN: 'out' (o elbowBendN: 1 cuando la mano está debajo del hombro en vista frontal).",
    });
  }
  if ((elbowFCrossed || bothElbowsIn) && !reported.has("elbowF")) {
    reported.add("elbowF");
    issues.push({
      severity: "error",
      code: "FRONT_LIMB_INVERTED",
      frame,
      message: `elbowF quedó invertido hacia el centro en t=${frame.toFixed(1)} (elbowF.x=${solved.elbowF[0].toFixed(1)} < shoulderF.x=${solved.shoulderF[0].toFixed(1)}).`,
      suggestion: "Usa elbowDirF: 'out' (o elbowBendF: -1 cuando la mano está debajo del hombro en vista frontal).",
    });
  }

  const kneesCrossed = solved.footF[0] - solved.footN[0] >= 4 && solved.kneeN[0] >= solved.kneeF[0] - 1;
  const kneeNCollapse = solved.footN[0] <= solved.hipN[0] + 1 ? solved.kneeN[0] - solved.hipN[0] : 0;
  const kneeFCollapse = solved.footF[0] >= solved.hipF[0] - 1 ? solved.hipF[0] - solved.kneeF[0] : 0;

  if ((kneesCrossed || kneeNCollapse > 4) && !reported.has("kneeN")) {
    reported.add("kneeN");
    const severe = kneesCrossed || kneeNCollapse > 5.5;
    issues.push({
      severity: severe ? "error" : "warning",
      code: "FRONT_LIMB_INVERTED",
      frame,
      message: `kneeN colapsa hacia adentro en vista ${spec.view} en t=${frame.toFixed(1)} (kneeN.x=${solved.kneeN[0].toFixed(1)}, hipN.x=${solved.hipN[0].toFixed(1)}).`,
      suggestion: "Usa kneeDirN: 'out' para mantener las rodillas alineadas con las puntas.",
    });
  }
  if ((kneesCrossed || kneeFCollapse > 4) && !reported.has("kneeF")) {
    reported.add("kneeF");
    const severe = kneesCrossed || kneeFCollapse > 5.5;
    issues.push({
      severity: severe ? "error" : "warning",
      code: "FRONT_LIMB_INVERTED",
      frame,
      message: `kneeF colapsa hacia adentro en vista ${spec.view} en t=${frame.toFixed(1)} (kneeF.x=${solved.kneeF[0].toFixed(1)}, hipF.x=${solved.hipF[0].toFixed(1)}).`,
      suggestion: "Usa kneeDirF: 'out' para mantener las rodillas alineadas con las puntas.",
    });
  }
}

/** Checks rigid handheld props against the head circle. */
export function checkHeadPropCollisions(
  spec: ExerciseMotionSpec,
  solved: SolvedPose,
  frame: number,
  reported: Set<string>,
  issues: MotionDiagnostic[],
): void {
  const head = solved.head;
  for (const prop of spec.props) {
    if (reported.has(prop.kind)) continue;

    if (prop.kind === "kettlebell") {
      const anchor = prop.attachTo ?? "handN";
      const h = solved[anchor];
      const s = prop.size ?? 1;
      let deg = 0;
      if (prop.swing !== false) {
        const sh = anchor === "handF" ? solved.shoulderF : solved.shoulderN;
        const armDeg = (Math.atan2(h[1] - sh[1], h[0] - sh[0]) * 180) / Math.PI - 90;
        deg = Math.max(-72, Math.min(72, armDeg * 0.72));
      }
      const rad = (deg * Math.PI) / 180;
      const bellCenter: MotionPt = [h[0] - Math.sin(rad) * 6.2 * s, h[1] + Math.cos(rad) * 6.2 * s];
      const minAllowed = HEAD_RADIUS + 4.6 * s;
      const d = distPt(head, bellCenter);
      if (d < minAllowed) {
        reported.add(prop.kind);
        issues.push({
          severity: "error",
          code: "HEAD_PROP_COLLISION",
          frame,
          message: `La pesa rusa (kettlebell) choca con la cabeza en t=${frame.toFixed(1)} (distancia ${d.toFixed(1)}px < ${minAllowed.toFixed(1)}px).`,
          suggestion: "Aleja ligeramente la mano del eje de la cabeza o usa attachTo: 'handsMid' frente al pecho.",
        });
      }
      continue;
    }

    if (prop.kind === "dumbbell") {
      const h = solved[prop.attachTo ?? "handN"];
      const s = prop.size ?? 1;
      const ref = prop.rotateWith ? solved[prop.rotateWith] : undefined;
      const deg = ref ? (Math.atan2(h[1] - ref[1], h[0] - ref[0]) * 180) / Math.PI + 90 : 0;
      const rad = (deg * Math.PI) / 180;
      const half = 7.5 * s;
      const p1: MotionPt = [h[0] - Math.cos(rad) * half, h[1] - Math.sin(rad) * half];
      const p2: MotionPt = [h[0] + Math.cos(rad) * half, h[1] + Math.sin(rad) * half];
      const minAllowed = HEAD_RADIUS + 3.2 * s;
      const d = pointToSegmentDist(head, p1, p2);
      if (d < minAllowed) {
        reported.add(prop.kind);
        issues.push({
          severity: "error",
          code: "HEAD_PROP_COLLISION",
          frame,
          message: `La mancuerna (dumbbell) se solapa con la cabeza en t=${frame.toFixed(1)} (distancia ${d.toFixed(1)}px < ${minAllowed.toFixed(1)}px).`,
          suggestion: "Separa las manos lateralmente o ajusta la altura del agarre para librar la cabeza.",
        });
      }
      continue;
    }

    if (prop.kind === "barbell") {
      const a = solved[prop.attachTo ?? prop.from ?? "handN"];
      const b = solved[prop.attachTo ?? prop.to ?? "handF"];
      const r = prop.plateRadius ?? 9.5;
      const sideMode = Boolean(prop.attachTo) || distPt(a, b) < 12;
      if (sideMode) {
        const mid: MotionPt = [(a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5];
        const minAllowed = HEAD_RADIUS + r * 0.78;
        const d = distPt(head, mid);
        if (d < minAllowed) {
          reported.add(prop.kind);
          issues.push({
            severity: "error",
            code: "HEAD_PROP_COLLISION",
            frame,
            message: `La barra (barbell) se solapa con la cabeza en t=${frame.toFixed(1)} (distancia ${d.toFixed(1)}px < ${minAllowed.toFixed(1)}px).`,
            suggestion: "Adelanta o eleva el recorrido de las manos respecto a la cabeza.",
          });
        }
      } else {
        const len = distPt(a, b);
        const oh = prop.overhang ?? 16;
        const ux = len > 1e-4 ? (b[0] - a[0]) / len : 1;
        const uy = len > 1e-4 ? (b[1] - a[1]) / len : 0;
        const p1: MotionPt = [a[0] - ux * oh, a[1] - uy * oh];
        const p2: MotionPt = [b[0] + ux * oh, b[1] + uy * oh];
        const minAllowed = HEAD_RADIUS + r * 0.7;
        const d = Math.min(distPt(head, p1), distPt(head, p2));
        if (d < minAllowed) {
          reported.add(prop.kind);
          issues.push({
            severity: "error",
            code: "HEAD_PROP_COLLISION",
            frame,
            message: `Un disco de la barra (barbell) se solapa con la cabeza en t=${frame.toFixed(1)} (distancia ${d.toFixed(1)}px < ${minAllowed.toFixed(1)}px).`,
            suggestion: "Amplía overhang o eleva la barra por encima de la cabeza en el punto alto.",
          });
        }
      }
      continue;
    }

    if (prop.kind === "plate" || prop.kind === "medicineBall") {
      const origin = prop.attachTo && prop.attachTo !== "stage" ? solved[prop.attachTo] : solved.handN;
      const r = (prop.radius ?? (prop.kind === "plate" ? 9 : 8.5)) * 0.78;
      const minAllowed = HEAD_RADIUS + r;
      const d = distPt(head, origin);
      if (d < minAllowed) {
        reported.add(prop.kind);
        issues.push({
          severity: "error",
          code: "HEAD_PROP_COLLISION",
          frame,
          message: `El prop '${prop.kind}' se solapa con la cabeza en t=${frame.toFixed(1)} (distancia ${d.toFixed(1)}px < ${minAllowed.toFixed(1)}px).`,
          suggestion: "Desplaza el agarre fuera del radio de la cabeza.",
        });
      }
    }
  }
}

/** Builds compact solved joint snapshots so callers can inspect real IK elbow/knee placement. */
export function buildResolvedKeyframes(
  spec: ExerciseMotionSpec,
  floorY: number,
): ResolvedKeyframeSummary[] {
  const opts = {
    swingLimbs: spec.swingLimbs,
    straightLegs: spec.straightLegs,
    facing: spec.facing ?? 1,
    floorY,
    dimFrontLegs: spec.dimFrontLegs,
  };
  const summarize = (label: ResolvedKeyframeSummary["label"], t: number, s: SolvedPose): ResolvedKeyframeSummary => ({
    label,
    t,
    head: rPt(s.head),
    elbowN: { pt: rPt(s.elbowN), tag: classifyJoint(spec, s.elbowN, s.shoulderN, s.elbowF, "N") },
    elbowF: { pt: rPt(s.elbowF), tag: classifyJoint(spec, s.elbowF, s.shoulderF, s.elbowN, "F") },
    kneeN: { pt: rPt(s.kneeN), tag: classifyJoint(spec, s.kneeN, s.hipN, s.kneeF, "N") },
    kneeF: { pt: rPt(s.kneeF), tag: classifyJoint(spec, s.kneeF, s.hipF, s.kneeN, "F") },
  });

  const startPose = solvePose(spec.start, spec.mid ?? spec.peak, 0, spec.view, opts);
  const midPose = spec.mid
    ? solvePose(spec.start, spec.mid, 1, spec.view, { ...opts, seedPose: startPose })
    : solvePose(spec.start, spec.peak, 0.5, spec.view, { ...opts, seedPose: startPose });
  const peakPose = spec.mid
    ? solvePose(spec.mid, spec.peak, 1, spec.view, { ...opts, seedPose: midPose })
    : solvePose(spec.start, spec.peak, 1, spec.view, { ...opts, seedPose: midPose });

  const out: ResolvedKeyframeSummary[] = [
    summarize("start", 0, startPose),
    summarize("mid", 0.5, midPose),
    summarize("peak", 1, peakPose),
  ];

  if (spec.alt) {
    const altPose = solvePose(spec.start, spec.alt, 1, spec.view, { ...opts, seedPose: startPose });
    out.push(summarize("alt", 1, altPose));
  }
  return out;
}
