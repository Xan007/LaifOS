import { z } from 'zod';

export const COOK_FOODS = [
  'water', 'milk', 'sauce', 'oil', 'greens', 'tomato', 'carrot', 'onion', 'potato', 'mushroom',
  'chicken', 'fish', 'meat', 'egg', 'beans', 'rice', 'pasta', 'dough', 'bread', 'cheese',
  'fruit', 'chocolate', 'batter', 'powder', 'butter', 'spices', 'pastry',
] as const;

export const COOK_VESSELS = [
  'bowl', 'pot', 'pan', 'tray', 'airfryer', 'oven', 'jar',
] as const;

export const COOK_ACTIONS = [
  'rinse', 'slice', 'grate', 'peel', 'knead', 'roll', 'pour', 'season', 'whisk', 'mix',
  'blend', 'boil', 'simmer', 'steam', 'saute', 'sear', 'flip', 'bake', 'airFry',
  'drain', 'chill', 'rest', 'plate', 'serve', 'preheat', 'press', 'sift', 'crush', 'custom',
] as const;

export const COOK_FINISHES = ['plain', 'golden', 'melted', 'foamy', 'bubbling'] as const;

export const COOK_MOTIONS = [
  'press', 'sprinkle', 'shake', 'rise', 'wobble', 'flip', 'stir',
] as const;

export const COOK_ANCHORS = [
  'board', 'bowl', 'pan', 'pot', 'tray', 'airfryer', 'oven', 'center',
] as const;

export const COOK_SURFACE_ANCHORS = {
  board: { x: 50, y: 75 },
  tray: { x: 50, y: 73 },
  bowl: { x: 50, y: 59 },
  pan: { x: 40, y: 68 },
  pot: { x: 50, y: 35 },
  airfryer: { x: 50, y: 75 },
  oven: { x: 50, y: 75 },
  center: { x: 50, y: 50 },
} as const;

export const COOK_UTENSILS = ['hand', 'spoon', 'knife', 'fork', 'spatula', 'whisk'] as const;

export const cookFoodSchema = z.enum(COOK_FOODS);
export const cookVesselSchema = z.enum(COOK_VESSELS);
export const cookActionSchema = z.enum(COOK_ACTIONS);
export const cookFinishSchema = z.enum(COOK_FINISHES);
export const cookMotionSchema = z.enum(COOK_MOTIONS);
export const cookAnchorSchema = z.enum(COOK_ANCHORS);
export const cookHexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use #RRGGBB hex color');

export const cookLayerObjectSchema = z.enum([
  ...COOK_FOODS,
  ...COOK_UTENSILS,
  'salt',
  'bubble',
  'steam',
  'drawing',
]);

// Only absolute vector commands inside a small local drawing area (-25..25).
function isCookPath(value: string) {
  if (!/^[MLQCZ0-9. ,\-]+$/.test(value) || /,\s*(?:,|[MLQCZ]|$)|[MLQCZ]\s*,/.test(value)) {
    return false;
  }
  const tokens = value.match(/[MLQCZ]|-?\d+(?:\.\d+)?/g);
  if (!tokens || tokens[0] !== 'M' || tokens.join('') !== value.replace(/[ ,]/g, '')) {
    return false;
  }
  const arity: Record<string, number> = { M: 2, L: 2, Q: 4, C: 6, Z: 0 };
  let index = 0;
  while (index < tokens.length) {
    const count = arity[tokens[index++]];
    if (count === undefined) return false;
    for (let i = 0; i < count; i++) {
      const n = Number(tokens[index++]);
      if (!Number.isFinite(n) || Math.abs(n) > 25) return false;
    }
  }
  return true;
}

const coord25 = z.number().finite().min(-25).max(25);
const paintOrNone = z.union([cookHexColorSchema, z.literal('none')]);
const strokeWidthSchema = z.number().finite().min(0.2).max(5).optional();

export const cookPathShapeSchema = z.object({
  type: z.literal('path').optional(),
  path: z.string().max(384).refine(isCookPath, 'Use absolute M L Q C Z with coordinates from -25 to 25'),
  fill: paintOrNone,
  stroke: cookHexColorSchema.optional(),
  width: strokeWidthSchema,
}).strict();

export const cookCircleShapeSchema = z.object({
  type: z.literal('circle'),
  cx: coord25,
  cy: coord25,
  r: z.number().finite().min(0.2).max(25),
  fill: paintOrNone,
  stroke: cookHexColorSchema.optional(),
  width: strokeWidthSchema,
}).strict();

export const cookEllipseShapeSchema = z.object({
  type: z.literal('ellipse'),
  cx: coord25,
  cy: coord25,
  rx: z.number().finite().min(0.2).max(25),
  ry: z.number().finite().min(0.2).max(25),
  fill: paintOrNone,
  stroke: cookHexColorSchema.optional(),
  width: strokeWidthSchema,
}).strict();

export const cookRectShapeSchema = z.object({
  type: z.literal('rect'),
  x: coord25,
  y: coord25,
  w: z.number().finite().min(0.2).max(50),
  h: z.number().finite().min(0.2).max(50),
  rx: z.number().finite().min(0).max(25).optional(),
  fill: paintOrNone,
  stroke: cookHexColorSchema.optional(),
  width: strokeWidthSchema,
}).strict();

export const cookLineShapeSchema = z.object({
  type: z.literal('line'),
  x1: coord25,
  y1: coord25,
  x2: coord25,
  y2: coord25,
  stroke: cookHexColorSchema,
  fill: z.literal('none').optional(),
  width: strokeWidthSchema,
}).strict();

export const cookShapeSchema = z.union([
  cookPathShapeSchema,
  cookCircleShapeSchema,
  cookEllipseShapeSchema,
  cookRectShapeSchema,
  cookLineShapeSchema,
]);

export const cookLayerFrameSchema = z.object({
  x: z.number().finite().min(0).max(100),
  y: z.number().finite().min(0).max(100),
  turn: z.number().finite().min(-360).max(360).optional(),
  size: z.number().finite().min(0.2).max(1.5).optional(),
  scaleX: z.number().finite().min(0.2).max(2.0).optional(),
  scaleY: z.number().finite().min(0.2).max(2.0).optional(),
  opacity: z.number().finite().min(0).max(1).optional(),
  hold: z.number().finite().min(0).max(5).optional(),
}).strict();

export const cookLayerSchema = z.object({
  object: cookLayerObjectSchema,
  tint: cookHexColorSchema.optional(),
  shapes: z.array(cookShapeSchema).min(1).max(12).optional(),
  easing: z.enum(['linear', 'smooth', 'snap']).optional(),
  motion: cookMotionSchema.optional(),
  anchor: cookAnchorSchema.optional(),
  dx: z.number().finite().min(-40).max(40).optional(),
  dy: z.number().finite().min(-40).max(40).optional(),
  size: z.number().finite().min(0.2).max(1.8).optional(),
  frames: z.array(cookLayerFrameSchema).min(1).max(8).optional(),
}).strict();

export const cookShotSchema = z.object({
  action: cookActionSchema,
  food: cookFoodSchema.optional(),
  tint: cookHexColorSchema.optional(),
  seconds: z.number().finite().min(2).max(12).optional(),
  surface: z.enum(['board', 'clear']).optional(),
  layers: z.array(cookLayerSchema).max(8).optional(),
  covered: z.boolean().optional(),
  vessel: cookVesselSchema.optional(),
  pace: z.enum(['gentle', 'regular', 'brisk']).optional(),
  hand: z.enum(['left', 'right', 'hidden']).optional(),
  finish: cookFinishSchema.optional(),
  fromFinish: cookFinishSchema.optional(),
  toFinish: cookFinishSchema.optional(),
}).strict();

export const cookSceneSchema = cookShotSchema.extend({
  then: z.array(cookShotSchema).max(3).optional(),
}).superRefine((scene, ctx) => {
  [scene, ...(scene.then ?? [])].forEach((shot, index) => {
    const basePath = index ? ['then', index - 1] : [];
    shot.layers?.forEach((layer, i) => {
      if ((layer.object === 'drawing') !== Boolean(layer.shapes)) {
        ctx.addIssue({
          code: 'custom',
          message: 'Only drawing requires shapes',
          path: [...basePath, 'layers', i, 'shapes'],
        });
      }
      if (!layer.frames?.length && !layer.motion) {
        ctx.addIssue({
          code: 'custom',
          message: 'Layer requires frames or motion',
          path: [...basePath, 'layers', i, 'frames'],
        });
      }
    });
    if (shot.action === 'custom' && !shot.layers?.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'Custom animations need at least one layer',
        path: [...basePath, 'layers'],
      });
    }
  });
});

export type CookFood = z.infer<typeof cookFoodSchema>;
export type CookVessel = z.infer<typeof cookVesselSchema>;
export type CookAction = z.infer<typeof cookActionSchema>;
export type CookFinish = z.infer<typeof cookFinishSchema>;
export type CookMotion = z.infer<typeof cookMotionSchema>;
export type CookAnchor = z.infer<typeof cookAnchorSchema>;
export type CookLayerObject = z.infer<typeof cookLayerObjectSchema>;
export type CookShape = z.infer<typeof cookShapeSchema>;
export type CookLayerFrame = z.infer<typeof cookLayerFrameSchema>;
export type CookLayer = z.infer<typeof cookLayerSchema>;
export type CookShot = z.infer<typeof cookShotSchema>;
export type CookScene = z.infer<typeof cookSceneSchema>;
