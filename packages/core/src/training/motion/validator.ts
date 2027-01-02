import {
  exerciseMotionSpecSchema,
  type ExerciseMotionSpec,
  type ExerciseMotionSpecInput,
  type MotionPoseInput,
  type MotionPt,
} from "../../schemas/training-motion.ts";
import { DEFAULT_FLOOR_Y, evaluateMotionFrame, resolveSpecFloorY } from "./kinematics.ts";
import { HEAD_RADIUS, MAX_NECK_LENGTH, MIN_NECK_LENGTH, measureAuthoredNeck } from "./neck.ts";
import {
  checkAuthoredFloorAndProps,
  checkAuthoredNeck,
  checkPoseReach,
  distPt,
  type MotionDiagnostic,
} from "./validator-checks.ts";
import {
  buildResolvedKeyframes,
  checkFrontLimbInversion,
  checkHeadPropCollisions,
  checkIkContinuity,
  type ResolvedJointSummary,
  type ResolvedKeyframeSummary,
} from "./validator-geometry.ts";

export type { MotionDiagnostic, ResolvedJointSummary, ResolvedKeyframeSummary };

export interface MotionValidationMetrics {
  frameCount: number;
  torsoLenRange: readonly [number, number];
  neckLenRange: readonly [number, number];
  maxArmReachRatio: number;
  maxLegReachRatio: number;
  minFloorClearance: number;
}

export interface MotionValidationResult {
  valid: boolean;
  issues: MotionDiagnostic[];
  fixes: string[];
  metrics?: MotionValidationMetrics;
  resolvedKeyframes?: ResolvedKeyframeSummary[];
  normalizedSpec?: ExerciseMotionSpec;
}

/** Applies safe non-destructive normalization (defaulting floor prop, repairing out-of-range explicit head). */
export function normalizeMotionSpec(
  rawSpec: ExerciseMotionSpecInput,
): { spec: ExerciseMotionSpec; fixes: string[] } {
  const parsed = exerciseMotionSpecSchema.parse(rawSpec);
  const fixes: string[] = [];
  const facing = parsed.facing ?? 1;

  const sanitizePose = (pose: MotionPoseInput, label: string): MotionPoseInput => {
    if (parsed.dimFrontLegs || (!pose.head && !pose.headOffset)) return pose;
    const m = measureAuthoredNeck(pose, parsed.view, facing);
    if (m.length < MIN_NECK_LENGTH - 1.5 || m.length > MAX_NECK_LENGTH + 2.5 || Math.abs(m.relAngleDeg) > 55) {
      const { head: _h, headOffset: _ho, ...clean } = pose;
      fixes.push(`Se normalizó ${label}.head a cuello neutro automático por geometría cervical fuera de rango.`);
      return clean;
    }
    return pose;
  };

  const hasFloor = parsed.props.some((p) => p.kind === "floor");
  const props = hasFloor ? parsed.props : [{ kind: "floor" as const, y: DEFAULT_FLOOR_Y }, ...parsed.props];
  if (!hasFloor) fixes.push(`Se añadió prop floor en y=${DEFAULT_FLOOR_Y}.`);

  return {
    spec: {
      ...parsed,
      props,
      start: sanitizePose(parsed.start, "start"),
      ...(parsed.mid ? { mid: sanitizePose(parsed.mid, "mid") } : {}),
      peak: sanitizePose(parsed.peak, "peak"),
      ...(parsed.alt ? { alt: sanitizePose(parsed.alt, "alt") } : {}),
    },
    fixes,
  };
}

/**
 * Validates a raw motionSpec structurally AND biomechanically across 11 sampled cycle frames (t = 0..1).
 * Returns concrete Spanish diagnostics, compact resolvedKeyframes, and a safely normalized spec.
 */
export function validateMotionSpec(rawSpec: unknown): MotionValidationResult {
  const parsed = exerciseMotionSpecSchema.safeParse(rawSpec);
  if (!parsed.success) {
    return {
      valid: false,
      fixes: [],
      issues: parsed.error.issues.map((err) => ({
        severity: "error",
        code: "SCHEMA_INVALID",
        message: `Campo '${err.path.join(".") || "motionSpec"}': ${err.message}.`,
        suggestion: "Revisa los tipos y rangos permitidos usando laifos_training_animation sin argumentos.",
      })),
    };
  }

  const spec = parsed.data;
  const issues: MotionDiagnostic[] = [];
  const floorY = resolveSpecFloorY(spec) ?? DEFAULT_FLOOR_Y;
  const facing = spec.facing ?? 1;

  if (spec.tempo === "alternate" && !spec.alt) {
    issues.push({
      severity: "warning",
      code: "MISSING_ALT_POSE",
      message: "tempo='alternate' no incluye pose 'alt'; el motor alternará usando solo start↔peak.",
      suggestion: "Incluye la pose 'alt' para alternar ambos lados o cambia tempo a 'rep'.",
    });
  }

  const poses: Array<readonly [string, MotionPoseInput]> = [
    ["start", spec.start],
    ...(spec.mid ? ([["mid", spec.mid]] as Array<readonly [string, MotionPoseInput]>) : []),
    ["peak", spec.peak],
    ...(spec.alt ? ([["alt", spec.alt]] as Array<readonly [string, MotionPoseInput]>) : []),
  ];

  let maxArmReachRatio = 0;
  let maxLegReachRatio = 0;
  const authoredTorsoLens: number[] = [];

  for (const [label, pose] of poses) {
    authoredTorsoLens.push(distPt(pose.hip, pose.shoulder));
    checkAuthoredNeck(pose, label, spec.view, facing, Boolean(spec.dimFrontLegs), issues);
    const reach = checkPoseReach(pose, label, spec.view, issues);
    maxArmReachRatio = Math.max(maxArmReachRatio, reach.armRatio);
    maxLegReachRatio = Math.max(maxLegReachRatio, reach.legRatio);
  }

  const torsoMinAuth = Math.min(...authoredTorsoLens);
  const torsoMaxAuth = Math.max(...authoredTorsoLens);
  if (!spec.dimFrontLegs && torsoMaxAuth - torsoMinAuth > Math.max(5.5, torsoMinAuth * 0.2)) {
    issues.push({
      severity: "error",
      code: "TORSO_LENGTH_DRIFT",
      message: `La longitud del torso cambia de ${torsoMinAuth.toFixed(1)}px a ${torsoMaxAuth.toFixed(1)}px entre poses.`,
      suggestion: "Mantén dist(hip, shoulder) constante (~29–31px) en start, mid, peak y alt.",
    });
  }

  checkAuthoredFloorAndProps(spec, poses, floorY, issues);
  checkIkContinuity(spec, floorY, issues);

  let minTorso = Infinity;
  let maxTorso = 0;
  let minNeck = Infinity;
  let maxNeck = 0;
  let minFloorClearance = Infinity;
  let worstFloor: { joint: string; y: number; clearance: number; frame: number } | null = null;
  let outOfBoundsReported = false;
  const frontReported = new Set<string>();
  const headPropReported = new Set<string>();

  for (let i = 0; i <= 10; i++) {
    const u = i / 10;
    const solved = evaluateMotionFrame(spec, u);
    const tLen = distPt(solved.hipCenter, solved.shoulderCenter);
    const nLen = distPt(solved.shoulderCenter, solved.head);
    minTorso = Math.min(minTorso, tLen);
    maxTorso = Math.max(maxTorso, tLen);
    minNeck = Math.min(minNeck, nLen);
    maxNeck = Math.max(maxNeck, nLen);

    for (const [key, pt] of Object.entries(solved) as Array<[string, MotionPt]>) {
      const margin = key === "head" ? HEAD_RADIUS : 0;
      const clearance = floorY - (pt[1] + margin);
      minFloorClearance = Math.min(minFloorClearance, clearance);
      if (!worstFloor || clearance < worstFloor.clearance) {
        worstFloor = { joint: key, y: pt[1], clearance, frame: u };
      }
      if (!outOfBoundsReported && (pt[0] < 4 || pt[0] > 256 || pt[1] < 4 || pt[1] > 152)) {
        outOfBoundsReported = true;
        issues.push({
          severity: "warning",
          code: "OUT_OF_STAGE_BOUNDS",
          frame: u,
          message: `La articulación ${key} se acerca al borde del escenario [${pt[0].toFixed(1)}, ${pt[1].toFixed(1)}] en t=${u.toFixed(1)}.`,
          suggestion: "Centra la figura dentro de x=[24..236], y=[16..136].",
        });
      }
    }

    checkFrontLimbInversion(spec, solved, u, frontReported, issues);
    checkHeadPropCollisions(spec, solved, u, headPropReported, issues);
  }

  if (worstFloor && worstFloor.clearance < -1) {
    const alreadySameJoint = issues.some(
      (issue) => issue.code === "FLOOR_PENETRATION" && issue.message.includes(`.${worstFloor!.joint} `),
    );
    if (!alreadySameJoint) {
      issues.push({
        severity: "error",
        code: "FLOOR_PENETRATION",
        frame: worstFloor.frame,
        message: `La articulación resuelta ${worstFloor.joint} baja del suelo en t=${worstFloor.frame.toFixed(1)} (y=${worstFloor.y.toFixed(1)}, floorY=${floorY}, clearance=${worstFloor.clearance.toFixed(2)}).`,
        suggestion: `Eleva la pose o cambia la dirección de doblez para mantener ${worstFloor.joint} en y <= ${floorY}.`,
      });
    }
  }

  const normalized = normalizeMotionSpec(spec);
  const resolvedKeyframes = buildResolvedKeyframes(spec, floorY);

  return {
    valid: !issues.some((issue) => issue.severity === "error"),
    issues,
    fixes: normalized.fixes,
    metrics: {
      frameCount: 11,
      torsoLenRange: [Number(minTorso.toFixed(2)), Number(maxTorso.toFixed(2))],
      neckLenRange: [Number(minNeck.toFixed(2)), Number(maxNeck.toFixed(2))],
      maxArmReachRatio: Number(maxArmReachRatio.toFixed(3)),
      maxLegReachRatio: Number(maxLegReachRatio.toFixed(3)),
      minFloorClearance: Number(minFloorClearance.toFixed(2)),
    },
    resolvedKeyframes,
    normalizedSpec: normalized.spec,
  };
}
