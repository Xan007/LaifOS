import { describe, expect, it } from 'vitest';
import { HEAD_RADIUS, MAX_NECK_LENGTH, MIN_NECK_LENGTH, validateMotionSpec } from '@laifos/core';
import { ALL_EXERCISE_MOTIONS, evaluateMotionFrame } from '../src/features/training/motion';
import { footPose } from '../src/features/training/motion/footPose';
import type { ExerciseMotionSpec, Pt } from '../src/features/training/motion/types';

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('all 44 built-in exercises biomechanical invariants', () => {
  it('maintains constant neck length, healthy cervical angle, torso rigidity, and floor clearance across t = 0..1', () => {
    for (const spec of Object.values(ALL_EXERCISE_MOTIONS)) {
      const floorY = spec.props.find((p) => p.kind === 'floor')?.y ?? 136;
      const torsoLens: number[] = [];

      for (let step = 0; step <= 10; step++) {
        const u = step / 10;
        const pose = evaluateMotionFrame(spec, u);

        // No NaN or Infinity anywhere in the solved skeleton.
        for (const [joint, [x, y]] of Object.entries(pose)) {
          expect(Number.isFinite(x) && Number.isFinite(y), `${spec.id}@${u}.${joint}`).toBe(true);
        }

        // Neck length within safe anatomical bounds.
        const neckLen = dist(pose.shoulderCenter, pose.head);
        const maxNeck = spec.dimFrontLegs ? 13.5 : MAX_NECK_LENGTH + 0.1;
        expect(neckLen, `${spec.id}@${u} neck min`).toBeGreaterThanOrEqual(MIN_NECK_LENGTH - 0.1);
        expect(neckLen, `${spec.id}@${u} neck max`).toBeLessThanOrEqual(maxNeck);

        // Cervical angle within safe range relative to hip->shoulder (except foreshortened front pushups).
        if (!spec.dimFrontLegs) {
          const torsoA = Math.atan2(pose.shoulderCenter[1] - pose.hipCenter[1], pose.shoulderCenter[0] - pose.hipCenter[0]);
          const neckA = Math.atan2(pose.head[1] - pose.shoulderCenter[1], pose.head[0] - pose.shoulderCenter[0]);
          let delta = neckA - torsoA;
          while (delta > Math.PI) delta -= Math.PI * 2;
          while (delta < -Math.PI) delta += Math.PI * 2;
          expect(Math.abs((delta * 180) / Math.PI), `${spec.id}@${u} neck angle`).toBeLessThanOrEqual(40);
        }

        // Head must never penetrate the floor.
        expect(pose.head[1] + HEAD_RADIUS, `${spec.id}@${u} head floor`).toBeLessThanOrEqual(floorY + 0.25);

        torsoLens.push(dist(pose.hipCenter, pose.shoulderCenter));
      }

      if (!spec.dimFrontLegs) {
        const drift = Math.max(...torsoLens) - Math.min(...torsoLens);
        expect(drift, `${spec.id} torso length drift`).toBeLessThan(1.5);
      }
    }
  });

  it('keeps shrimp-squat rear hand connected to held rear foot and passes validator on all 44 rigs', () => {
    const shrimp = ALL_EXERCISE_MOTIONS['ex-shrimp-squat']!;
    for (let step = 0; step <= 10; step++) {
      const pose = evaluateMotionFrame(shrimp, step / 10);
      expect(dist(pose.handF, pose.footF), `shrimp gap @${step}`).toBeLessThan(2.5);
    }

    for (const spec of Object.values(ALL_EXERCISE_MOTIONS)) {
      const report = validateMotionSpec(spec);
      const errors = report.issues.filter((issue) => issue.severity === 'error');
      expect(errors, `${spec.id}: ${JSON.stringify(errors)}`).toEqual([]);
    }
  });

  it('mirrors footPose toe contact accurately for facing=-1 without lifting shoe off the floor', () => {
    const leftPushup: ExerciseMotionSpec = {
      id: 'custom-left-pushup',
      view: 'side',
      tempo: 'rep',
      cycleMs: 2600,
      phaseLabel: 'Izquierda',
      facing: -1,
      footMode: 'toes',
      straightLegs: true,
      props: [{ kind: 'floor', y: 136 }],
      start: { hip: [139, 116], shoulder: [111, 104], handN: [104, 134], footN: [178, 134], elbowBendN: -1, kneeBendN: 1 },
      peak: { hip: [137, 125], shoulder: [107, 122], handN: [104, 134], footN: [178, 134], elbowBendN: -1, kneeBendN: 1 },
    };
    const pose = evaluateMotionFrame(leftPushup, 0);
    const fp = footPose(leftPushup, pose, 'N');
    const rad = (fp.tilt * Math.PI) / 180;
    // Transform local toe (5.8, 1.8) through scale(-1, 1) -> rotate(tilt) -> translate(ankle).
    const toeX = fp.ankle[0] + (-5.8) * Math.cos(rad) - 1.8 * Math.sin(rad);
    const toeY = fp.ankle[1] + (-5.8) * Math.sin(rad) + 1.8 * Math.cos(rad);
    expect(toeX).toBeCloseTo(178, 1);
    expect(toeY).toBeCloseTo(136, 1);
    expect(fp.tilt).toBeLessThan(0);
  });
});
