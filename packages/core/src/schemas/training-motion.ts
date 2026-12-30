import { z } from "zod";

export const motionPointSchema = z.tuple([
  z.number().finite().min(-40).max(300),
  z.number().finite().min(-40).max(200),
]);
export type MotionPt = readonly [number, number];

const shapeXSchema = z.number().finite().min(-120).max(300);
const shapeYSchema = z.number().finite().min(-120).max(200);

export const MOTION_VIEWS = ["side", "front"] as const;
export const motionViewSchema = z.enum(MOTION_VIEWS);
export type MotionView = z.infer<typeof motionViewSchema>;

export const MOTION_TEMPOS = ["rep", "eccentric", "hold", "alternate"] as const;
export const motionTempoSchema = z.enum(MOTION_TEMPOS);
export type MotionTempo = z.infer<typeof motionTempoSchema>;

export const MOTION_JOINT_ANCHORS = [
  "head",
  "shoulderN",
  "shoulderF",
  "elbowN",
  "elbowF",
  "handN",
  "handF",
  "hipN",
  "hipF",
  "kneeN",
  "kneeF",
  "footN",
  "footF",
  "torsoMid",
  "shoulderCenter",
  "hipCenter",
] as const;
const normalizeJointAlias = (val: unknown) =>
  val === "hip" ? "hipCenter" : val === "shoulder" ? "shoulderCenter" : val;

export const motionJointAnchorSchema = z.preprocess(
  normalizeJointAlias,
  z.enum(MOTION_JOINT_ANCHORS),
);
export type MotionJointAnchor = z.infer<typeof motionJointAnchorSchema>;

export const MOTION_ANCHORS = ["stage", ...MOTION_JOINT_ANCHORS] as const;
export const motionAnchorSchema = z.preprocess(
  normalizeJointAlias,
  z.enum(MOTION_ANCHORS),
);
export type MotionAnchor = z.infer<typeof motionAnchorSchema>;

export const MOTION_TONES = ["ink", "inkSoft", "accent", "surface", "line"] as const;
export const motionToneSchema = z.enum(MOTION_TONES);
export type MotionTone = z.infer<typeof motionToneSchema>;

export const MOTION_PAINT_TONES = ["ink", "inkSoft", "accent", "surface", "line", "none"] as const;
export const motionPaintToneSchema = z.enum(MOTION_PAINT_TONES);
export type MotionPaintTone = z.infer<typeof motionPaintToneSchema>;

export const MOTION_FOOT_MODES = ["auto", "floor", "toes", "heels", "free"] as const;
export const motionFootModeSchema = z.enum(MOTION_FOOT_MODES);
export type MotionFootMode = z.infer<typeof motionFootModeSchema>;

export const SWING_LIMBS = ["handN", "handF", "footN", "footF"] as const;
export const swingLimbSchema = z.enum(SWING_LIMBS);
export type SwingLimb = z.infer<typeof swingLimbSchema>;

export const CONTACT_ACCENTS = ["handN", "handF", "footN", "footF", "elbowN", "kneeN"] as const;
export const contactAccentSchema = z.enum(CONTACT_ACCENTS);
export type ContactAccent = z.infer<typeof contactAccentSchema>;

export const SAFE_SVG_PATH_RE = /^[MmLlHhVvCcSsQqTtAaZz0-9.,+\-\s]+$/;

const shapeStyleFields = {
  fill: motionPaintToneSchema.optional(),
  stroke: motionPaintToneSchema.optional(),
  strokeWidth: z.number().finite().min(0.4).max(8).optional(),
  dashed: z.boolean().optional(),
  opacity: z.number().finite().min(0.05).max(1).optional(),
};

export const motionShapeSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("line"),
    x1: shapeXSchema,
    y1: shapeYSchema,
    x2: shapeXSchema,
    y2: shapeYSchema,
    ...shapeStyleFields,
  }),
  z.object({
    type: z.literal("rect"),
    x: shapeXSchema,
    y: shapeYSchema,
    w: z.number().finite().min(0.5).max(300),
    h: z.number().finite().min(0.5).max(200),
    rx: z.number().finite().min(0).max(40).optional(),
    ...shapeStyleFields,
  }),
  z.object({
    type: z.literal("circle"),
    cx: shapeXSchema,
    cy: shapeYSchema,
    r: z.number().finite().min(0.5).max(120),
    ...shapeStyleFields,
  }),
  z.object({
    type: z.literal("ellipse"),
    cx: shapeXSchema,
    cy: shapeYSchema,
    rx: z.number().finite().min(0.5).max(140),
    ry: z.number().finite().min(0.5).max(140),
    ...shapeStyleFields,
  }),
  z.object({
    type: z.literal("polyline"),
    points: z.array(z.tuple([shapeXSchema, shapeYSchema])).min(2).max(24),
    closed: z.boolean().optional(),
    ...shapeStyleFields,
  }),
  z.object({
    type: z.literal("path"),
    d: z.string().trim().min(1).max(600).regex(SAFE_SVG_PATH_RE),
    ...shapeStyleFields,
  }),
  z.object({
    type: z.literal("label"),
    x: shapeXSchema,
    y: shapeYSchema,
    text: z.string().trim().min(1).max(24),
    tone: motionToneSchema.optional(),
    opacity: z.number().finite().min(0.05).max(1).optional(),
  }),
]);
export type MotionShape = z.infer<typeof motionShapeSchema>;

export const motionEndpointSchema = z.union([motionPointSchema, motionJointAnchorSchema]);
export type MotionEndpoint = z.infer<typeof motionEndpointSchema>;

const normalizeTetherProp = (val: unknown) => {
  if (!val || typeof val !== "object" || Array.isArray(val)) return val;
  const raw = val as Record<string, unknown>;
  if (raw.kind !== "tether") return val;
  if (raw.fromPoint === undefined && raw.toPoint === undefined) return val;
  const { fromPoint, toPoint, ...rest } = raw;
  return {
    ...rest,
    ...(fromPoint !== undefined ? { from: fromPoint } : {}),
    ...(toPoint !== undefined ? { to: toPoint } : {}),
  };
};

const rawMotionPropSpecSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("floor"),
    y: z.number().finite().min(40).max(180).optional(),
  }),
  z.object({
    kind: z.literal("wall"),
    x: z.number().finite().min(-40).max(300),
    side: z.enum(["left", "right"]).optional(),
  }),
  z.object({
    kind: z.literal("bench"),
    x: z.number().finite().min(-40).max(300),
    y: z.number().finite().min(-40).max(200),
    w: z.number().finite().min(1).max(280),
    h: z.number().finite().min(1).max(180).optional(),
  }),
  z.object({
    kind: z.literal("bar"),
    x1: z.number().finite().min(-40).max(300),
    x2: z.number().finite().min(-40).max(300),
    y: z.number().finite().min(-40).max(200),
    uprights: z.boolean().optional(),
  }),
  z.object({
    kind: z.literal("parallettes"),
    x: z.number().finite().min(-40).max(300),
    y: z.number().finite().min(-40).max(200),
    w: z.number().finite().min(1).max(260),
    h: z.number().finite().min(1).max(160),
  }),
  z.object({
    kind: z.literal("frame"),
    x: z.number().finite().min(-40).max(300),
    yTop: z.number().finite().min(-40).max(160).optional(),
  }),
  z.object({
    kind: z.literal("step"),
    x: z.number().finite().min(-40).max(300),
    y: z.number().finite().min(-40).max(200),
    w: z.number().finite().min(1).max(260),
  }),
  z.object({
    kind: z.literal("band"),
    anchor: motionPointSchema,
    target: motionJointAnchorSchema.optional(),
    tone: motionToneSchema.optional(),
    layer: z.enum(["back", "front"]).optional(),
  }),
  z.object({
    kind: z.literal("tether"),
    from: motionEndpointSchema,
    to: motionEndpointSchema,
    tone: motionToneSchema.optional(),
    strokeWidth: z.number().finite().min(0.5).max(8).optional(),
    dashed: z.boolean().optional(),
    opacity: z.number().finite().min(0.1).max(1).optional(),
    layer: z.enum(["back", "front"]).optional(),
  }),
  z.object({
    kind: z.literal("custom"),
    layer: z.enum(["back", "front"]).optional(),
    attachTo: motionAnchorSchema.optional(),
    rotateWith: motionJointAnchorSchema.optional(),
    shapes: z.array(motionShapeSchema).min(1).max(24),
  }),
]);
export const motionPropSpecSchema = z.preprocess(normalizeTetherProp, rawMotionPropSpecSchema);
export type MotionPropSpec = z.infer<typeof motionPropSpecSchema>;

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
  elbowBendN: bendSignSchema.optional(),
  elbowBendF: bendSignSchema.optional(),
  kneeBendN: bendSignSchema.optional(),
  kneeBendF: bendSignSchema.optional(),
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
  peak: motionPoseInputSchema,
  alt: motionPoseInputSchema.optional(),
  guides: z.array(motionGuideSpecSchema).max(12).optional(),
  contactAccents: z.array(contactAccentSchema).max(6).optional(),
  swingLimbs: z.array(swingLimbSchema).max(4).optional(),
  brightFarArm: z.boolean().optional(),
  dimFrontLegs: z.boolean().optional(),
});
export type ExerciseMotionSpec = z.infer<typeof exerciseMotionSpecSchema>;
export type ExerciseMotionSpecInput = z.input<typeof exerciseMotionSpecSchema>;
