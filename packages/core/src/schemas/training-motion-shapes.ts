import { z } from "zod";

export const motionPointSchema = z.tuple([
  z.number().finite().min(-40).max(300),
  z.number().finite().min(-40).max(200),
]);
export type MotionPt = readonly [number, number];

const shapeXSchema = z.number().finite().min(-120).max(300);
const shapeYSchema = z.number().finite().min(-120).max(200);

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
  "handsMid",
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
