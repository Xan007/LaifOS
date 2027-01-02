import { describe, expect, it } from "vitest";
import {
  evaluateMotionFrame,
  evaluateMotionMeta,
  evaluateTempoWeight,
  exerciseMotionSpecSchema,
  getMotionAnimationGuide,
  HEAD_RADIUS,
  MAX_NECK_LENGTH,
  MIN_NECK_LENGTH,
  NECK_LENGTH,
  solve2Bone,
  solvePose,
  validateMotionSpec,
  type ExerciseMotionSpec,
  type MotionPoseInput,
  type MotionPt,
} from "../src/index.ts";

const dist = (a: MotionPt, b: MotionPt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe("core motion biomechanics solver", () => {
  it("derives neutral cervical alignment along hip->shoulder and clamps extreme authored heads", () => {
    const start: MotionPoseInput = { hip: [120, 120], shoulder: [150, 110], handN: [155, 134], footN: [82, 134] };
    const peak: MotionPoseInput = { hip: [120, 126], shoulder: [150, 124], handN: [155, 134], footN: [82, 134] };

    for (let i = 0; i <= 10; i++) {
      const p = solvePose(start, peak, i / 10, "side", { floorY: 136 });
      expect(dist(p.shoulderCenter, p.head)).toBeCloseTo(NECK_LENGTH, 3);
      const torsoA = Math.atan2(p.shoulderCenter[1] - p.hipCenter[1], p.shoulderCenter[0] - p.hipCenter[0]);
      const neckA = Math.atan2(p.head[1] - p.shoulderCenter[1], p.head[0] - p.shoulderCenter[0]);
      expect(Math.abs(neckA - torsoA)).toBeLessThan(0.01);
    }

    // Extreme giraffe/twisted legacy head gets biomechanically clamped without breaking.
    const brokenStart: MotionPoseInput = { ...start, head: [150, 80] };
    const brokenPeak: MotionPoseInput = { ...peak, head: [120, 140] };
    for (let i = 0; i <= 10; i++) {
      const p = solvePose(brokenStart, brokenPeak, i / 10, "side", { floorY: 136 });
      const nLen = dist(p.shoulderCenter, p.head);
      expect(nLen).toBeGreaterThanOrEqual(MIN_NECK_LENGTH - 0.05);
      expect(nLen).toBeLessThanOrEqual(MAX_NECK_LENGTH + 0.05);
      expect(p.head[1] + HEAD_RADIUS).toBeLessThanOrEqual(136.05);
    }
  });

  it("keeps torso length strictly constant during large 90-degree trunk hinges", () => {
    const start: MotionPoseInput = { hip: [120, 125], shoulder: [90, 125], handN: [100, 125], footN: [155, 134] };
    const peak: MotionPoseInput = { hip: [120, 125], shoulder: [120, 95], handN: [140, 105], footN: [155, 134] };

    for (let i = 0; i <= 10; i++) {
      const p = solvePose(start, peak, i / 10, "side", { floorY: 136 });
      expect(dist(p.hipCenter, p.shoulderCenter)).toBeCloseTo(30, 3);
    }
  });

  it("eliminates 2-bone IK popping near full extension via C1 soft-clamping", () => {
    const root: MotionPt = [100, 100];
    let prevJoint: MotionPt | null = null;
    for (let x = 128; x <= 135; x += 0.1) {
      const { joint, end } = solve2Bone(root, [x, 100], 16.5, 16, 1, false);
      expect(Number.isFinite(joint[0]) && Number.isFinite(joint[1])).toBe(true);
      expect(Number.isFinite(end[0]) && Number.isFinite(end[1])).toBe(true);
      if (prevJoint) {
        expect(dist(prevJoint, joint)).toBeLessThan(0.45);
      }
      prevJoint = joint;
    }
  });

  it("preserves exact circular arc radius on swingLimbs and prevents supine head floor clipping", () => {
    const bridge: ExerciseMotionSpec = exerciseMotionSpecSchema.parse({
      view: "side",
      tempo: "rep",
      phaseLabel: "Puente",
      props: [{ kind: "floor", y: 136 }],
      start: { hip: [125, 131], shoulder: [95, 131], handN: [127, 134], footN: [148, 134] },
      peak: { hip: [122.7, 119.5], shoulder: [95, 131], handN: [127, 134], footN: [148, 134] },
    });
    for (let i = 0; i <= 10; i++) {
      const p = evaluateMotionFrame(bridge, i / 10);
      expect(p.head[1] + HEAD_RADIUS).toBeLessThanOrEqual(136.05);
      expect(dist(p.shoulderCenter, p.head)).toBeCloseTo(NECK_LENGTH, 2);
    }

    const curlA: MotionPoseInput = { hip: [128, 94], shoulder: [128, 64], handN: [128, 95], footN: [128, 135] };
    const curlB: MotionPoseInput = { hip: [128, 94], shoulder: [128, 64], handN: [159, 64], footN: [128, 135] };
    const mid = solvePose(curlA, curlB, 0.5, "side", { swingLimbs: ["handN"], floorY: 136 });
    expect(dist(mid.shoulderN, mid.handN)).toBeCloseTo(31, 0);
  });

  it("applies organic biomechanical tempo profiles and subtle breathing on static holds", () => {
    // Rep: concentric reaches peak before 0.5, holds at 0.5, eccentric descends slower.
    expect(evaluateTempoWeight("rep", 0)).toBe(0);
    expect(evaluateTempoWeight("rep", 0.45)).toBe(1);
    expect(evaluateTempoWeight("rep", 0.25)).toBeGreaterThan(0.5);
    expect(evaluateTempoWeight("rep", 0.75)).toBeGreaterThan(0.35);

    // Alternate: symmetric +1 at 0.25 and -1 at 0.75.
    expect(evaluateTempoWeight("alternate", 0.25)).toBe(1);
    expect(evaluateTempoWeight("alternate", 0.75)).toBe(-1);

    // Static hold with identical start/peak breathes gently instead of freezing completely.
    const staticHold = exerciseMotionSpecSchema.parse({
      view: "side",
      tempo: "hold",
      phaseLabel: "Isométrico",
      props: [{ kind: "floor", y: 136 }],
      start: { hip: [125, 119], shoulder: [155, 117.5], handN: [171, 134], footN: [86, 134] },
      peak: { hip: [125, 119], shoulder: [155, 117.5], handN: [171, 134], footN: [86, 134] },
    });
    const f0 = evaluateMotionFrame(staticHold, 0);
    const f25 = evaluateMotionFrame(staticHold, 0.25);
    expect(dist(f0.shoulderCenter, f25.shoulderCenter)).toBeGreaterThan(0.2);
    expect(dist(f25.hipCenter, f25.shoulderCenter)).toBeCloseTo(dist(f0.hipCenter, f0.shoulderCenter), 1);
  });

  it("keeps 100% backward compatibility with legacy motionSpecs and validates all guide examples cleanly", () => {
    const legacy = exerciseMotionSpecSchema.parse({
      view: "side",
      tempo: "rep",
      phaseLabel: "Legado",
      props: [
        { kind: "floor", y: 136 },
        { kind: "tether", fromPoint: [100, 30], to: "shoulder" },
      ],
      start: { hip: [128, 94], shoulder: [128, 64], headOffset: [0, -1], handN: [130, 94], footN: [128, 134] },
      peak: { hip: [128, 94], shoulder: [128, 64], headOffset: [0, -1], handN: [142, 72], footN: [128, 134] },
    });
    expect(legacy.props[1]).toMatchObject({ kind: "tether", from: [100, 30], to: "shoulderCenter" });
    expect(validateMotionSpec(legacy).valid).toBe(true);

    const guide = getMotionAnimationGuide();
    for (const [name, example] of Object.entries(guide.examples)) {
      const report = validateMotionSpec(example);
      expect(report.valid, `guide example ${name}: ${JSON.stringify(report.issues)}`).toBe(true);
    }
  });

  it("keeps front shoulder press elbow outward across shoulder height with semantic elbowDirN='out' and prevents 180° flips", () => {
    const press = exerciseMotionSpecSchema.parse({
      view: "front",
      tempo: "rep",
      phaseLabel: "Press frontal",
      props: [
        { kind: "floor", y: 136 },
        { kind: "kettlebell", attachTo: "handN", swing: false, size: 0.9 },
      ],
      start: {
        hip: [130, 94], shoulder: [130, 64],
        handN: [104, 64], handF: [148, 92],
        footN: [122, 134], footF: [138, 134],
        elbowDirN: "down", elbowDirF: "out", kneeDirN: "out", kneeDirF: "out",
      },
      peak: {
        hip: [130, 94], shoulder: [130, 64],
        handN: [112, 34], handF: [148, 92],
        footN: [122, 134], footF: [138, 134],
        elbowDirN: "out", elbowDirF: "out", kneeDirN: "out", kneeDirF: "out",
      },
    });
    const report = validateMotionSpec(press);
    expect(report.valid, JSON.stringify(report.issues)).toBe(true);
    for (let i = 0; i <= 10; i++) {
      const p = evaluateMotionFrame(press, i / 10);
      expect(p.elbowN[0]).toBeLessThan(p.shoulderN[0]);
    }

    // Legacy numeric -1/-1 crossing shoulder height is protected by temporal continuity guard.
    const numericPress = {
      ...press,
      start: { ...press.start, elbowDirN: undefined, elbowBendN: -1 as const },
      peak: { ...press.peak, elbowDirN: undefined, elbowBendN: -1 as const },
    };
    const numReport = validateMotionSpec(numericPress);
    const flips = numReport.issues.filter((i) => i.code === "IK_JOINT_FLIP");
    expect(flips).toHaveLength(0);
  });

  it("blocks resolved IK FLOOR_PENETRATION, FRONT_LIMB_INVERTED, HEAD_PROP_COLLISION, and IK_JOINT_FLIP", () => {
    // 1. Authored joints above floor, but solved knee drops underground.
    const kneeSink = validateMotionSpec({
      view: "side",
      tempo: "rep",
      phaseLabel: "Rodilla hundida",
      props: [{ kind: "floor", y: 136 }],
      start: {
        hip: [130, 126], shoulder: [130, 96],
        handN: [140, 110], footN: [160, 134],
        kneeBendN: 1,
      },
      peak: {
        hip: [130, 126], shoulder: [130, 96],
        handN: [140, 110], footN: [160, 134],
        kneeBendN: 1,
      },
    });
    expect(kneeSink.valid).toBe(false);
    expect(kneeSink.issues.some((i) => i.code === "FLOOR_PENETRATION")).toBe(true);

    // 2. Inverted front elbows (crossed inward toward chest).
    const invertedTwist = validateMotionSpec({
      view: "front",
      tempo: "rep",
      phaseLabel: "Codos cruzados",
      props: [{ kind: "floor", y: 136 }],
      start: {
        hip: [130, 96], shoulder: [130, 66],
        handN: [118, 86], handF: [142, 86],
        footN: [122, 134], footF: [138, 134],
        elbowBendN: -1, elbowBendF: 1,
      },
      peak: {
        hip: [130, 96], shoulder: [130, 66],
        handN: [118, 86], handF: [142, 86],
        footN: [122, 134], footF: [138, 134],
        elbowBendN: -1, elbowBendF: 1,
      },
    });
    expect(invertedTwist.valid).toBe(false);
    expect(invertedTwist.issues.some((i) => i.code === "FRONT_LIMB_INVERTED")).toBe(true);
    expect(invertedTwist.resolvedKeyframes?.[0]?.elbowN.tag).toBe("crossed-in");

    // 3. Head-prop collision with kettlebell overlapping head.
    const kbHit = validateMotionSpec({
      view: "front",
      tempo: "rep",
      phaseLabel: "Choque cabeza",
      props: [{ kind: "floor", y: 136 }, { kind: "kettlebell", attachTo: "handN", swing: false, size: 1 }],
      start: {
        hip: [130, 94], shoulder: [130, 64],
        handN: [130, 48], handF: [148, 88],
        footN: [122, 134], footF: [138, 134],
        elbowDirN: "out", elbowDirF: "out",
      },
      peak: {
        hip: [130, 94], shoulder: [130, 64],
        handN: [130, 48], handF: [148, 88],
        footN: [122, 134], footF: [138, 134],
        elbowDirN: "out", elbowDirF: "out",
      },
    });
    expect(kbHit.valid).toBe(false);
    expect(kbHit.issues.some((i) => i.code === "HEAD_PROP_COLLISION")).toBe(true);

    // 4. Continuity guard prevents sudden IK flips even with conflicting numeric bend signs.
    const conflictingBend = validateMotionSpec({
      view: "front",
      tempo: "rep",
      phaseLabel: "Cambio brusco",
      props: [{ kind: "floor", y: 136 }],
      start: {
        hip: [130, 94], shoulder: [130, 64],
        handN: [104, 64], handF: [148, 92],
        footN: [122, 134], footF: [138, 134],
        elbowBendN: -1, elbowDirF: "out",
      },
      peak: {
        hip: [130, 94], shoulder: [130, 64],
        handN: [112, 34], handF: [148, 92],
        footN: [122, 134], footF: [138, 134],
        elbowBendN: 1, elbowDirF: "out",
      },
    });
    expect(conflictingBend.issues.filter((i) => i.code === "IK_JOINT_FLIP")).toHaveLength(0);
  });

  it("supports view:'back', mid waypoints, tempo:'cycle', handsMid, headYaw, torsoTwist, and resolvedKeyframes", () => {
    const spec = exerciseMotionSpecSchema.parse({
      view: "back",
      tempo: "cycle",
      cycleMs: 2800,
      phaseLabel: "Halo espalda",
      limbLayers: { armN: "back", armF: "back" },
      props: [
        { kind: "floor", y: 136 },
        { kind: "kettlebell", attachTo: "handsMid", swing: false, size: 0.85 },
      ],
      start: {
        hip: [130, 94], shoulder: [130, 64],
        headYaw: 0, torsoTwist: 0,
        handN: [124, 82], handF: [136, 82],
        footN: [122, 134], footF: [138, 134],
        elbowDirN: "out", elbowDirF: "out", kneeDirN: "out", kneeDirF: "out",
      },
      mid: {
        hip: [130, 94], shoulder: [130, 64],
        headYaw: -0.5, torsoTwist: -0.4,
        handN: [112, 82], handF: [122, 82],
        footN: [122, 134], footF: [138, 134],
        elbowDirN: "out", elbowDirF: "out", kneeDirN: "out", kneeDirF: "out",
      },
      peak: {
        hip: [130, 94], shoulder: [130, 64],
        headYaw: 0.5, torsoTwist: 0.4,
        handN: [138, 82], handF: [148, 82],
        footN: [122, 134], footF: [138, 134],
        elbowDirN: "out", elbowDirF: "out", kneeDirN: "out", kneeDirF: "out",
      },
    });
    const report = validateMotionSpec(spec);
    expect(report.valid, JSON.stringify(report.issues)).toBe(true);
    expect(report.resolvedKeyframes?.map((k) => k.label)).toEqual(["start", "mid", "peak"]);

    const frameStart = evaluateMotionFrame(spec, 0);
    expect(frameStart.handsMid[0]).toBeCloseTo(130, 1);
    const metaMid = evaluateMotionMeta(spec, 1 / 3);
    expect(metaMid.headYaw).toBeCloseTo(-0.5, 2);
    expect(metaMid.torsoTwist).toBeCloseTo(-0.4, 2);
  });
});
