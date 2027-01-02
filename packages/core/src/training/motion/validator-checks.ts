import type { ExerciseMotionSpec, MotionPoseInput, MotionPt, MotionView } from "../../schemas/training-motion.ts";
import { DEFAULT_ARM, DEFAULT_LEG } from "./kinematics.ts";
import { HEAD_RADIUS, MAX_NECK_LENGTH, MIN_NECK_LENGTH, measureAuthoredNeck } from "./neck.ts";

export interface MotionDiagnostic {
  severity: "error" | "warning";
  code:
    | "SCHEMA_INVALID"
    | "NECK_LENGTH_OUT_OF_RANGE"
    | "NECK_ANGLE_EXTREME"
    | "LIMB_UNREACHABLE"
    | "TORSO_LENGTH_DRIFT"
    | "FLOOR_PENETRATION"
    | "IK_JOINT_FLIP"
    | "FRONT_LIMB_INVERTED"
    | "HEAD_PROP_COLLISION"
    | "MISSING_ALT_POSE"
    | "PROP_DISCONNECTED"
    | "OUT_OF_STAGE_BOUNDS";
  message: string;
  suggestion: string;
  frame?: number;
}

export function distPt(a: MotionPt, b: MotionPt): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

export function checkPoseReach(
  pose: MotionPoseInput,
  label: string,
  view: MotionView,
  issues: MotionDiagnostic[],
): { armRatio: number; legRatio: number } {
  const frontal = view === "front" || view === "back";
  const [a1, a2] = pose.armLen ?? DEFAULT_ARM;
  const [l1, l2] = pose.legLen ?? DEFAULT_LEG;
  const armMax = a1 + a2;
  const legMax = l1 + l2;
  const shW = pose.shoulderHalfW ?? (frontal ? 9.5 : 0);
  const hpW = pose.hipHalfW ?? (frontal ? 5.5 : 0);
  const shN: MotionPt = pose.shoulderN ?? (frontal ? [pose.shoulder[0] - shW, pose.shoulder[1]] : pose.shoulder);
  const shF: MotionPt = pose.shoulderF ?? (frontal ? [pose.shoulder[0] + shW, pose.shoulder[1]] : [pose.shoulder[0] + 2, pose.shoulder[1] - 1.5]);
  const hpN: MotionPt = pose.hipN ?? (frontal ? [pose.hip[0] - hpW, pose.hip[1]] : pose.hip);
  const hpF: MotionPt = pose.hipF ?? (frontal ? [pose.hip[0] + hpW, pose.hip[1]] : [pose.hip[0] + 2, pose.hip[1] - 1]);
  const handF: MotionPt = pose.handF ?? (view === "side" ? [pose.handN[0] + 4, pose.handN[1] - 2] : pose.handN);
  const footF: MotionPt = pose.footF ?? (view === "side" ? [pose.footN[0] + 4, pose.footN[1] - 2] : pose.footN);

  let armRatio = 0;
  for (const [limb, ratio] of [["handN", distPt(shN, pose.handN) / armMax], ["handF", distPt(shF, handF) / armMax]] as const) {
    armRatio = Math.max(armRatio, ratio);
    if (ratio > 1.05) {
      issues.push({
        severity: "error",
        code: "LIMB_UNREACHABLE",
        message: `${label}.${limb} está al ${(ratio * 100).toFixed(0)}% del alcance máximo del brazo (${armMax.toFixed(1)}px).`,
        suggestion: `Acerca ${label}.${limb} al hombro hasta <= ${armMax.toFixed(1)}px o acerca shoulder/hip al objetivo.`,
      });
    }
  }
  let legRatio = 0;
  for (const [limb, ratio] of [["footN", distPt(hpN, pose.footN) / legMax], ["footF", distPt(hpF, footF) / legMax]] as const) {
    legRatio = Math.max(legRatio, ratio);
    if (ratio > 1.05) {
      issues.push({
        severity: "error",
        code: "LIMB_UNREACHABLE",
        message: `${label}.${limb} está al ${(ratio * 100).toFixed(0)}% del alcance máximo de la pierna (${legMax.toFixed(1)}px).`,
        suggestion: `Acerca ${label}.${limb} a la cadera hasta <= ${legMax.toFixed(1)}px o ajusta la altura de hip.`,
      });
    }
  }
  return { armRatio, legRatio };
}

export function checkAuthoredNeck(
  pose: MotionPoseInput,
  label: string,
  view: MotionView,
  facing: 1 | -1,
  dimFrontLegs: boolean,
  issues: MotionDiagnostic[],
) {
  if (dimFrontLegs) return;
  const m = measureAuthoredNeck(pose, view, facing);
  if (!m.explicit) return;
  if (m.length < MIN_NECK_LENGTH - 0.5 || m.length > MAX_NECK_LENGTH + 0.8) {
    issues.push({
      severity: "error",
      code: "NECK_LENGTH_OUT_OF_RANGE",
      message: `${label}.head produce un cuello de ${m.length.toFixed(1)}px (rango sano: ${MIN_NECK_LENGTH}–${MAX_NECK_LENGTH}px).`,
      suggestion: `Omite ${label}.head para derivar cuello neutro automático (10.6px) o usa ${label}.neckTilt (-28 a 34°).`,
    });
  }
  if (Math.abs(m.relAngleDeg) > 42) {
    issues.push({
      severity: "error",
      code: "NECK_ANGLE_EXTREME",
      message: `${label}.head dobla el cuello ${m.relAngleDeg.toFixed(0)}° respecto al eje hip→shoulder (máximo sano ±34°).`,
      suggestion: `Elimina ${label}.head/${label}.headOffset extremo y usa neckTilt entre -28 y 34 grados.`,
    });
  }
}

export function checkAuthoredFloorAndProps(
  spec: ExerciseMotionSpec,
  poses: ReadonlyArray<readonly [string, MotionPoseInput]>,
  floorY: number,
  issues: MotionDiagnostic[],
) {
  for (const [label, pose] of poses) {
    const rawPts: Array<[string, MotionPt]> = [
      ["hip", pose.hip],
      ["shoulder", pose.shoulder],
      ["handN", pose.handN],
      ["footN", pose.footN],
      ...(pose.handF ? ([["handF", pose.handF]] as Array<[string, MotionPt]>) : []),
      ...(pose.footF ? ([["footF", pose.footF]] as Array<[string, MotionPt]>) : []),
      ...(pose.head ? ([["head", pose.head]] as Array<[string, MotionPt]>) : []),
    ];
    for (const [joint, pt] of rawPts) {
      const limit = joint === "head" ? floorY - HEAD_RADIUS + 1.5 : floorY + 1.5;
      if (pt[1] > limit) {
        issues.push({
          severity: "error",
          code: "FLOOR_PENETRATION",
          message: `${label}.${joint} atraviesa el suelo (y=${pt[1].toFixed(1)} > ${limit.toFixed(1)}).`,
          suggestion: `Sube ${label}.${joint}[1] a <= ${Math.floor(limit - 1)}.`,
        });
      }
    }
  }
  for (const prop of spec.props) {
    if (prop.kind === "step" && prop.y >= floorY) {
      issues.push({
        severity: "error",
        code: "PROP_DISCONNECTED",
        message: `El prop 'step' tiene y=${prop.y} >= suelo (${floorY}).`,
        suggestion: `Coloca step.y por encima del suelo (por ejemplo y=${floorY - 12}).`,
      });
    }
    if (prop.kind === "bar") {
      const startH = Math.min(Math.abs(spec.start.handN[1] - prop.y), Math.abs((spec.start.handF?.[1] ?? spec.start.handN[1]) - prop.y));
      const peakH = Math.min(Math.abs(spec.peak.handN[1] - prop.y), Math.abs((spec.peak.handF?.[1] ?? spec.peak.handN[1]) - prop.y));
      if (startH > 18 && peakH > 18) {
        issues.push({
          severity: "warning",
          code: "PROP_DISCONNECTED",
          message: `Las manos quedan lejos de la barra en y=${prop.y} (distancia mínima ${Math.min(startH, peakH).toFixed(1)}px).`,
          suggestion: `Alinea handN.y y handF.y con bar.y (${prop.y}) en la fase de agarre.`,
        });
      }
    }
  }
}
