import type {
  ContactAccent,
  MotionAnchor,
  MotionFootMode,
  MotionJointAnchor,
  MotionPaintTone,
  MotionShape,
  MotionTempo,
  MotionTone,
  MotionView,
  SwingLimb,
} from '@laifos/core';

export type {
  ContactAccent,
  MotionAnchor,
  MotionFootMode,
  MotionJointAnchor,
  MotionPaintTone,
  MotionShape,
  MotionTempo,
  MotionTone,
  MotionView,
  SwingLimb,
};

export type Pt = readonly [number, number];

export type MotionEndpoint = Pt | MotionJointAnchor;

export type PropSpec =
  | { kind: 'floor'; y?: number }
  | { kind: 'wall'; x: number; side?: 'left' | 'right' }
  | { kind: 'bench'; x: number; y: number; w: number; h?: number }
  | { kind: 'bar'; x1: number; x2: number; y: number; uprights?: boolean }
  | { kind: 'parallettes'; x: number; y: number; w: number; h: number }
  | { kind: 'frame'; x: number; yTop?: number }
  | { kind: 'step'; x: number; y: number; w: number }
  | { kind: 'band'; anchor: Pt; target?: MotionJointAnchor; tone?: MotionTone; layer?: 'back' | 'front' }
  | {
      kind: 'tether';
      from: MotionEndpoint;
      to: MotionEndpoint;
      tone?: MotionTone;
      strokeWidth?: number;
      dashed?: boolean;
      opacity?: number;
      layer?: 'back' | 'front';
    }
  | {
      kind: 'custom';
      layer?: 'back' | 'front';
      attachTo?: MotionAnchor;
      rotateWith?: MotionJointAnchor;
      shapes: readonly MotionShape[];
    };

export interface PoseInput {
  /** Hip center [x, y]. */
  hip: Pt;
  /** Shoulder center [x, y]. */
  shoulder: Pt;
  /** Optional explicit head center; otherwise derived along hip->shoulder axis. */
  head?: Pt;
  /** Optional head offset [dx, dy] added to derived head center. */
  headOffset?: Pt;
  /** Near/left hand target [x, y]. */
  handN: Pt;
  /** Far/right hand target [x, y]. */
  handF?: Pt;
  /** Near/left foot target [x, y]. */
  footN: Pt;
  /** Far/right foot target [x, y]. */
  footF?: Pt;
  /** Optional pinned stationary elbow/knee coordinates (e.g., planted forearm in plank or knee on floor). */
  elbowN?: Pt;
  elbowF?: Pt;
  kneeN?: Pt;
  kneeF?: Pt;
  /** Optional explicit shoulder/hip corners for tilted front-facing torsos (e.g. side plank). */
  shoulderN?: Pt;
  shoulderF?: Pt;
  hipN?: Pt;
  hipF?: Pt;
  /** Elbow bend sign for 2-bone IK (+1 or -1). */
  elbowBendN?: 1 | -1;
  elbowBendF?: 1 | -1;
  /** Knee bend sign for 2-bone IK (+1 or -1). */
  kneeBendN?: 1 | -1;
  kneeBendF?: 1 | -1;
  /** Optional limb length overrides [upper, lower]. */
  armLen?: readonly [number, number];
  legLen?: readonly [number, number];
  /** Optional front-view half shoulder/hip horizontal widths. */
  shoulderHalfW?: number;
  hipHalfW?: number;
}

export type GuideSpec =
  | { kind: 'arrow'; from: Pt; to: Pt; double?: boolean }
  | { kind: 'line'; from: Pt; to: Pt; dashed?: boolean }
  | { kind: 'dot'; at: Pt }
  | { kind: 'diamondInset'; x: number; y: number };

export interface ExerciseMotionSpec {
  id: string;
  view: MotionView;
  tempo: MotionTempo;
  cycleMs: number;
  phaseLabel: string;
  /** Keep knees aligned with the projected hip-to-ankle segment. */
  straightLegs?: boolean;
  /** Optional character facing direction (1 = right, -1 = left). */
  facing?: 1 | -1;
  /** Optional override for front-facing shoe rendering. */
  frontShoes?: boolean;
  /** Optional foot contact rule for custom rigs. */
  footMode?: MotionFootMode;
  props: readonly PropSpec[];
  start: PoseInput;
  peak: PoseInput;
  /** Optional third pose for alternating movements (e.g. archer push-up/row left/right). */
  alt?: PoseInput;
  /** Optional visual cues highlighting the biomechanical difference of this progression. */
  guides?: readonly GuideSpec[];
  /** Accent dots on contact points (hands/feet/elbows/knees) that define grip or stance. */
  contactAccents?: readonly ContactAccent[];
  /** Limbs whose free endpoint swings in a polar arc around its root joint to preserve rigid bone length. */
  swingLimbs?: readonly SwingLimb[];
  /** Renders the far arm in foreground ink (e.g., top arm pointing up in side plank). */
  brightFarArm?: boolean;
  /** Renders front-view legs in muted depth color so perspective legs don't clutter wide push-ups/rows. */
  dimFrontLegs?: boolean;
}

export interface SolvedPose {
  head: Pt;
  shoulderN: Pt;
  shoulderF: Pt;
  elbowN: Pt;
  elbowF: Pt;
  handN: Pt;
  handF: Pt;
  hipN: Pt;
  hipF: Pt;
  kneeN: Pt;
  kneeF: Pt;
  footN: Pt;
  footF: Pt;
  torsoMid: Pt;
  shoulderCenter: Pt;
  hipCenter: Pt;
}
