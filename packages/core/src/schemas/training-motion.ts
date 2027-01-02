import { z } from "zod";
import {
  motionPointSchema,
  motionPropSpecSchema,
} from "./training-motion-props.ts";

export {
  MOTION_ANCHORS,
  MOTION_JOINT_ANCHORS,
  MOTION_PAINT_TONES,
  MOTION_PROP_KINDS,
  MOTION_TONES,
  SAFE_SVG_PATH_RE,
  motionAnchorSchema,
  motionEndpointSchema,
  motionJointAnchorSchema,
  motionPaintToneSchema,
  motionPointSchema,
  motionPropSpecSchema,
  motionShapeSchema,
  motionToneSchema,
  type MotionAnchor,
  type MotionEndpoint,
  type MotionJointAnchor,
  type MotionPaintTone,
  type MotionPropSpec,
  type MotionPt,
  type MotionShape,
  type MotionTone,
} from "./training-motion-props.ts";

export const MOTION_VIEWS = ["side", "front", "back"] as const;
export const motionViewSchema = z.enum(MOTION_VIEWS);
export type MotionView = z.infer<typeof motionViewSchema>;

export const MOTION_TEMPOS = ["rep", "eccentric", "hold", "alternate", "cycle"] as const;
export const motionTempoSchema = z.enum(MOTION_TEMPOS);
export type MotionTempo = z.infer<typeof motionTempoSchema>;

export const MOTION_BEND_DIRS = [
  "out",
  "in",
  "down",
  "up",
  "back",
  "forward",
  "left",
  "right",
] as const;
export const motionBendDirSchema = z.enum(MOTION_BEND_DIRS);
export type MotionBendDir = z.infer<typeof motionBendDirSchema>;

export const bendHintSchema = z.union([z.literal(1), z.literal(-1), motionBendDirSchema]);
export type MotionBendHint = z.infer<typeof bendHintSchema>;

export const LIMB_LAYER_VALUES = ["front", "back"] as const;
export const limbLayerValueSchema = z.enum(LIMB_LAYER_VALUES);
export type LimbLayerValue = z.infer<typeof limbLayerValueSchema>;

export const limbLayersSchema = z.object({
  armN: limbLayerValueSchema.optional(),
  armF: limbLayerValueSchema.optional(),
  legN: limbLayerValueSchema.optional(),
  legF: limbLayerValueSchema.optional(),
});
export type LimbLayers = z.infer<typeof limbLayersSchema>;

export const MOTION_FOOT_MODES = ["auto", "floor", "toes", "heels", "free"] as const;
export const motionFootModeSchema = z.enum(MOTION_FOOT_MODES);
export type MotionFootMode = z.infer<typeof motionFootModeSchema>;

export const SWING_LIMBS = ["handN", "handF", "footN", "footF"] as const;
export const swingLimbSchema = z.enum(SWING_LIMBS);
export type SwingLimb = z.infer<typeof swingLimbSchema>;

export const CONTACT_ACCENTS = ["handN", "handF", "footN", "footF", "elbowN", "kneeN"] as const;
export const contactAccentSchema = z.enum(CONTACT_ACCENTS);
export type ContactAccent = z.infer<typeof contactAccentSchema>;

export const motionGuideSpecSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("arrow"),
    from: motionPointSchema,
    to: motionPointSchema,
    double: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("line"),
    from: motionPointSchema,
    to: motionPointSchema,
    dashed: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("dot"),
    at: motionPointSchema,
  }),
  z.object({
    kind: z.literal("diamondInset"),
    x: z.number().finite().min(-40).max(300),
    y: z.number().finite().min(-40).max(200),
  }),
]);
export type MotionGuideSpec = z.infer<typeof motionGuideSpecSchema>;

const limbLenSchema = z.tuple([
  z.number().finite().min(4).max(40),
  z.number().finite().min(4).max(40),
]);
const bendSignSchema = z.union([z.literal(1), z.literal(-1)]);

export const motionPoseInputSchema = z.object({
  hip: motionPointSchema,
  shoulder: motionPointSchema,
  head: motionPointSchema.optional(),
  headOffset: z.tuple([z.number().finite().min(-40).max(40), z.number().finite().min(-40).max(40)]).optional(),
  /** Optional cervical flexion/extension in degrees relative to torso axis (+flexion, -extension). */
  neckTilt: z.number().finite().min(-40).max(45).optional(),
  handN: motionPointSchema,
  handF: motionPointSchema.optional(),
  footN: motionPointSchema,
  footF: motionPointSchema.optional(),
  elbowN: motionPointSchema.optional(),
  elbowF: motionPointSchema.optional(),
  kneeN: motionPointSchema.optional(),
  kneeF: motionPointSchema.optional(),
  shoulderN: motionPointSchema.optional(),
  shoulderF: motionPointSchema.optional(),
  hipN: motionPointSchema.optional(),
  hipF: motionPointSchema.optional(),
  elbowBendN: bendHintSchema.optional(),
  elbowBendF: bendHintSchema.optional(),
  kneeBendN: bendHintSchema.optional(),
  kneeBendF: bendHintSchema.optional(),
  elbowDirN: motionBendDirSchema.optional(),
  elbowDirF: motionBendDirSchema.optional(),
  kneeDirN: motionBendDirSchema.optional(),
  kneeDirF: motionBendDirSchema.optional(),
  /** Optional 2.5D head yaw (-1 left, 0 front/centered, +1 right). */
  headYaw: z.number().finite().min(-1).max(1).optional(),
  /** Optional visual torso twist (-1..+1) that foreshortens front/back shoulders and shifts shading. */
  torsoTwist: z.number().finite().min(-1).max(1).optional(),
  armLen: limbLenSchema.optional(),
  legLen: limbLenSchema.optional(),
  shoulderHalfW: z.number().finite().min(0).max(30).optional(),
  hipHalfW: z.number().finite().min(0).max(24).optional(),
});
export type MotionPoseInput = z.infer<typeof motionPoseInputSchema>;

export const exerciseMotionSpecSchema = z.object({
  id: z.string().trim().min(1).max(120).optional(),
  view: motionViewSchema,
  tempo: motionTempoSchema,
  cycleMs: z.number().int().min(600).max(10000).default(2600),
  phaseLabel: z.string().trim().min(1).max(80),
  straightLegs: z.boolean().optional(),
  facing: bendSignSchema.optional(),
  frontShoes: z.boolean().optional(),
  footMode: motionFootModeSchema.optional(),
  props: z.array(motionPropSpecSchema).max(20).default([{ kind: "floor", y: 136 }]),
  start: motionPoseInputSchema,
  mid: motionPoseInputSchema.optional(),
  peak: motionPoseInputSchema,
  alt: motionPoseInputSchema.optional(),
  limbLayers: limbLayersSchema.optional(),
  guides: z.array(motionGuideSpecSchema).max(12).optional(),
  contactAccents: z.array(contactAccentSchema).max(6).optional(),
  swingLimbs: z.array(swingLimbSchema).max(4).optional(),
  brightFarArm: z.boolean().optional(),
  dimFrontLegs: z.boolean().optional(),
});
export type ExerciseMotionSpec = z.infer<typeof exerciseMotionSpecSchema>;
export type ExerciseMotionSpecInput = z.input<typeof exerciseMotionSpecSchema>;
