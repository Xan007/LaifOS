import type {
  ContactAccent,
  ExerciseMotionSpec as CoreExerciseMotionSpec,
  LimbLayers,
  MotionAnchor,
  MotionBendDir,
  MotionBendHint,
  MotionEndpoint,
  MotionFootMode,
  MotionFrameMeta,
  MotionGuideSpec,
  MotionJointAnchor,
  MotionPaintTone,
  MotionPoseInput,
  MotionPropSpec,
  MotionPt,
  MotionShape,
  MotionTempo,
  MotionTone,
  MotionView,
  SolvedPose,
  SwingLimb,
} from '@laifos/core';

export type {
  ContactAccent,
  LimbLayers,
  MotionAnchor,
  MotionBendDir,
  MotionBendHint,
  MotionEndpoint,
  MotionFootMode,
  MotionFrameMeta,
  MotionGuideSpec,
  MotionJointAnchor,
  MotionPaintTone,
  MotionShape,
  MotionTempo,
  MotionTone,
  MotionView,
  SolvedPose,
  SwingLimb,
};

export type Pt = MotionPt;
export type PropSpec = MotionPropSpec;
export type PoseInput = MotionPoseInput;
export type GuideSpec = MotionGuideSpec;

export interface ExerciseMotionSpec extends Omit<CoreExerciseMotionSpec, 'id'> {
  id: string;
}
