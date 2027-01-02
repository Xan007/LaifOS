import { exerciseMotionSpecSchema, getMotionAnimationGuide, type ExerciseMotionSpecInput } from '@laifos/core';
import { ALL_EXERCISE_MOTIONS } from './index';
import type { ExerciseMotionSpec } from './types';

export interface MotionLabItem {
  readonly id: string;
  readonly title: string;
  readonly tag: string;
  readonly spec: ExerciseMotionSpec;
}

const examples = getMotionAnimationGuide().examples;
const parseExample = (id: string, input: ExerciseMotionSpecInput): ExerciseMotionSpec => ({
  ...exerciseMotionSpecSchema.parse(input),
  id,
});

const KETTLEBELL_SWING_SPEC: ExerciseMotionSpec = {
  id: 'lab-kettlebell-swing',
  view: 'side',
  tempo: 'rep',
  cycleMs: 2200,
  phaseLabel: 'Bisagra de cadera y péndulo',
  footMode: 'floor',
  swingLimbs: ['handN', 'handF'],
  props: [
    { kind: 'floor', y: 136 },
    { kind: 'kettlebell', attachTo: 'handN', swing: true, size: 1.05, tone: 'accent', layer: 'front' },
  ],
  start: {
    hip: [112, 100], shoulder: [137, 84], neckTilt: 6,
    handN: [123, 111], handF: [127, 109], footN: [124, 134], footF: [128, 134],
    elbowBendN: 1, kneeBendN: -1,
  },
  peak: {
    hip: [126, 93], shoulder: [128, 63],
    handN: [158, 72], handF: [162, 70], footN: [124, 134], footF: [128, 134],
    elbowBendN: 1, kneeBendN: -1,
  },
};

const BARBELL_DEADLIFT_SPEC: ExerciseMotionSpec = {
  id: 'lab-barbell-deadlift',
  view: 'side',
  tempo: 'rep',
  cycleMs: 2800,
  phaseLabel: 'Peso muerto con barra',
  footMode: 'floor',
  props: [
    { kind: 'floor', y: 136 },
    { kind: 'barbell', attachTo: 'handN', plateRadius: 10, tone: 'accent', layer: 'front' },
  ],
  start: {
    hip: [110, 104], shoulder: [135, 88], neckTilt: 6,
    handN: [139, 120], handF: [143, 119], footN: [126, 134], footF: [130, 134],
    elbowBendN: 1, kneeBendN: -1,
  },
  peak: {
    hip: [126, 93], shoulder: [128, 63],
    handN: [134, 95], handF: [138, 93], footN: [126, 134], footF: [130, 134],
    elbowBendN: 1, kneeBendN: -1,
  },
};

export const MOTION_LAB_SHOWCASE: readonly MotionLabItem[] = [
  { id: 'ex-plank', title: 'Plancha frontal', tag: 'Cuello neutro / Hold', spec: ALL_EXERCISE_MOTIONS['ex-plank']! },
  { id: 'ex-pushup', title: 'Flexiones normales', tag: 'Torso sólido / Soft IK', spec: ALL_EXERCISE_MOTIONS['ex-pushup']! },
  { id: 'ex-pike-pushup', title: 'Flexiones en pica', tag: 'Cuello y trípode', spec: ALL_EXERCISE_MOTIONS['ex-pike-pushup']! },
  { id: 'ex-decline-pushup', title: 'Flexiones declinadas', tag: 'Banco + pies elevados', spec: ALL_EXERCISE_MOTIONS['ex-decline-pushup']! },
  { id: 'ex-glute-bridge', title: 'Puente de glúteo', tag: 'Cabeza sin atravesar suelo', spec: ALL_EXERCISE_MOTIONS['ex-glute-bridge']! },
  { id: 'ex-shrimp-squat', title: 'Sentadilla camarón', tag: 'Mano sujeta pie real', spec: ALL_EXERCISE_MOTIONS['ex-shrimp-squat']! },
  { id: 'lab-weighted-stick', title: 'Remo con palo y mochila', tag: 'Prop: weightedStick', spec: parseExample('lab-weighted-stick', examples.homeWeightedStickRow!) },
  { id: 'lab-rings-row', title: 'Remo en anillas', tag: 'Prop: rings', spec: parseExample('lab-rings-row', examples.ringsRow!) },
  { id: 'lab-jump-rope', title: 'Saltar cuerda', tag: 'Prop: jumpRope', spec: parseExample('lab-jump-rope', examples.jumpRope!) },
  { id: 'lab-ab-wheel', title: 'Rueda abdominal', tag: 'Prop: abWheel + mat', spec: parseExample('lab-ab-wheel', examples.abWheelRollout!) },
  { id: 'lab-kettlebell-swing', title: 'Swing con pesa rusa', tag: 'Prop: kettlebell', spec: KETTLEBELL_SWING_SPEC },
  { id: 'lab-barbell-deadlift', title: 'Peso muerto con barra', tag: 'Prop: barbell', spec: BARBELL_DEADLIFT_SPEC },
  { id: 'lab-dumbbell-curl', title: 'Curl con mancuerna', tag: 'Prop: dumbbell', spec: parseExample('lab-dumbbell-curl', examples.dumbbellCurl!) },
  { id: 'lab-front-kb-press', title: 'Press frontal con pesa rusa', tag: 'Front + elbowDir out', spec: parseExample('lab-front-kb-press', examples.frontKettlebellPress!) },
  { id: 'lab-russian-twists', title: 'Russian Twists con pesa rusa', tag: 'headYaw + torsoTwist + handsMid', spec: parseExample('lab-russian-twists', examples.russianTwistsKettlebell!) },
  { id: 'lab-mat-bridge', title: 'Movilidad en colchoneta', tag: 'Prop: mat', spec: parseExample('lab-mat-bridge', examples.floorCoreWithMat!) },
];
