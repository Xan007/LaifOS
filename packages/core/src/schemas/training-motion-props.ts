import { z } from "zod";
import {
  motionAnchorSchema,
  motionEndpointSchema,
  motionJointAnchorSchema,
  motionPointSchema,
  motionShapeSchema,
  motionToneSchema,
} from "./training-motion-shapes.ts";

export * from "./training-motion-shapes.ts";

const layerSchema = z.enum(["back", "front"]);
const sideSchema = z.enum(["left", "right"]);
const coordX = z.number().finite().min(-40).max(300);
const coordY = z.number().finite().min(-40).max(200);
const floorCoord = z.number().finite().min(40).max(180);

const normalizeEndpointProp = (val: unknown) => {
  if (!val || typeof val !== "object" || Array.isArray(val)) return val;
  const raw = val as Record<string, unknown>;
  if (raw.kind !== "tether" && raw.kind !== "towel") return val;
  if (raw.fromPoint === undefined && raw.toPoint === undefined) return val;
  const { fromPoint, toPoint, ...rest } = raw;
  return {
    ...rest,
    ...(fromPoint !== undefined ? { from: fromPoint } : {}),
    ...(toPoint !== undefined ? { to: toPoint } : {}),
  };
};

export const MOTION_PROP_KINDS = [
  "floor", "wall", "bench", "bar", "parallettes", "frame", "step", "band", "tether", "custom",
  "rings", "mat", "jumpRope", "backpack", "weightedStick", "ledge", "box", "chair",
  "abWheel", "doorAnchor", "towel",
  "dumbbell", "kettlebell", "barbell", "plate", "medicineBall", "swissBall", "foamRoller", "pullupAssistBand",
] as const;

const rawMotionPropSpecSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("floor"), y: floorCoord.optional() }),
  z.object({ kind: z.literal("wall"), x: coordX, side: sideSchema.optional() }),
  z.object({ kind: z.literal("bench"), x: coordX, y: coordY, w: z.number().finite().min(1).max(280), h: z.number().finite().min(1).max(180).optional() }),
  z.object({ kind: z.literal("bar"), x1: coordX, x2: coordX, y: coordY, uprights: z.boolean().optional() }),
  z.object({ kind: z.literal("parallettes"), x: coordX, y: coordY, w: z.number().finite().min(1).max(260), h: z.number().finite().min(1).max(160) }),
  z.object({ kind: z.literal("frame"), x: coordX, yTop: z.number().finite().min(-40).max(160).optional() }),
  z.object({ kind: z.literal("step"), x: coordX, y: coordY, w: z.number().finite().min(1).max(260) }),
  z.object({ kind: z.literal("band"), anchor: motionPointSchema, target: motionJointAnchorSchema.optional(), sag: z.number().finite().min(-40).max(40).optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("tether"), from: motionEndpointSchema, to: motionEndpointSchema, sag: z.number().finite().min(-50).max(50).optional(), tone: motionToneSchema.optional(), strokeWidth: z.number().finite().min(0.5).max(8).optional(), dashed: z.boolean().optional(), opacity: z.number().finite().min(0.1).max(1).optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("custom"), layer: layerSchema.optional(), attachTo: motionAnchorSchema.optional(), rotateWith: motionJointAnchorSchema.optional(), shapes: z.array(motionShapeSchema).min(1).max(24) }),
  z.object({ kind: z.literal("rings"), anchorY: z.number().finite().min(-20).max(120).optional(), x1: coordX.optional(), x2: coordX.optional(), attachHands: z.boolean().optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("mat"), x: coordX, y: coordY.optional(), w: z.number().finite().min(20).max(260), thickness: z.number().finite().min(1.5).max(10).optional(), tone: motionToneSchema.optional() }),
  z.object({ kind: z.literal("jumpRope"), from: motionJointAnchorSchema.optional(), to: motionJointAnchorSchema.optional(), floorY: floorCoord.optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("backpack"), attachTo: motionAnchorSchema.optional(), offset: z.tuple([z.number().finite().min(-40).max(40), z.number().finite().min(-40).max(40)]).optional(), w: z.number().finite().min(6).max(36).optional(), h: z.number().finite().min(8).max(40).optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("weightedStick"), from: motionJointAnchorSchema.optional(), to: motionJointAnchorSchema.optional(), overhang: z.number().finite().min(0).max(36).optional(), load: z.enum(["backpack", "bag", "plates", "none"]).optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("ledge"), x: coordX, y: coordY, w: z.number().finite().min(8).max(260), h: z.number().finite().min(4).max(160).optional(), side: sideSchema.optional(), tone: motionToneSchema.optional() }),
  z.object({ kind: z.literal("box"), x: coordX, y: coordY, w: z.number().finite().min(8).max(240), h: z.number().finite().min(4).max(160).optional(), tone: motionToneSchema.optional() }),
  z.object({ kind: z.literal("chair"), x: coordX, y: coordY, w: z.number().finite().min(12).max(120), backSide: sideSchema.optional(), backH: z.number().finite().min(12).max(80).optional(), tone: motionToneSchema.optional() }),
  z.object({ kind: z.literal("abWheel"), attachTo: motionJointAnchorSchema.optional(), radius: z.number().finite().min(4).max(16).optional(), floorY: floorCoord.optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("doorAnchor"), x: coordX, y: coordY, side: sideSchema.optional(), tone: motionToneSchema.optional() }),
  z.object({ kind: z.literal("towel"), from: motionEndpointSchema, to: motionEndpointSchema, sag: z.number().finite().min(-40).max(40).optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("dumbbell"), attachTo: motionJointAnchorSchema.optional(), rotateWith: motionJointAnchorSchema.optional(), size: z.number().finite().min(0.6).max(2).optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("kettlebell"), attachTo: motionJointAnchorSchema.optional(), swing: z.boolean().optional(), size: z.number().finite().min(0.6).max(2).optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("barbell"), from: motionJointAnchorSchema.optional(), to: motionJointAnchorSchema.optional(), attachTo: motionJointAnchorSchema.optional(), plateRadius: z.number().finite().min(5).max(16).optional(), overhang: z.number().finite().min(0).max(36).optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("plate"), attachTo: motionAnchorSchema.optional(), radius: z.number().finite().min(4).max(16).optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("medicineBall"), attachTo: motionAnchorSchema.optional(), radius: z.number().finite().min(4).max(16).optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("swissBall"), x: coordX, y: coordY.optional(), radius: z.number().finite().min(10).max(32).optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
  z.object({ kind: z.literal("foamRoller"), x: coordX, y: coordY.optional(), radius: z.number().finite().min(3.5).max(12).optional(), tone: motionToneSchema.optional() }),
  z.object({ kind: z.literal("pullupAssistBand"), barAnchor: motionPointSchema, target: motionJointAnchorSchema.optional(), tone: motionToneSchema.optional(), layer: layerSchema.optional() }),
]);

export const motionPropSpecSchema = z.preprocess(normalizeEndpointProp, rawMotionPropSpecSchema);
export type MotionPropSpec = z.infer<typeof motionPropSpecSchema>;
