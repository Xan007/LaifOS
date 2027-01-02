import { z } from 'zod';
import { idSchema as id, isoTimestampSchema as date } from './common.ts';
export const stores = z.enum(['exito', 'ara', 'd1', 'fruver', 'otro']);
export const aisles = z.enum([
  'proteinas',
  'frutas_verduras',
  'despensa',
  'lacteos',
  'bebidas',
  'aseo',
  'panaderia',
  'otros',
]);
export const units = z.enum(['und', 'g', 'kg', 'ml', 'l', 'paq']);
export const recipeUnits = z.enum([
  'und',
  'g',
  'kg',
  'ml',
  'l',
  'paq',
  'cdta',
  'cda',
  'taza',
  'pizca',
  'diente',
  'rama',
  'al_gusto',
]);
export const cop = z.number().int().min(0).max(999999999);
const name = z.string().trim().min(1).max(160),
  plu = z.string().trim().min(1).max(32).optional(),
  ean = z
    .string()
    .regex(/^(?:\d{8}|\d{12,14})$/)
    .optional();
const record = { id, updatedAt: date.optional(), deletedAt: date.nullish() };
const measure = z.number().finite().nonnegative().optional();
export const nutritionSchema = z.object({
  sodiumMgPer100g: measure,
  sodiumMgPerServing: measure,
  proteinGPer100g: measure,
  proteinGPerServing: measure,
  sugarsGPer100g: measure,
  saturatedFatGPer100g: measure,
  ingredients: z.string().max(5000).optional(),
  nutriScore: z.string().optional(),
  novaGroup: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
  healthVerdict: z.enum(['good', 'watch', 'avoid', 'unknown']),
  healthNote: name.optional(),
  source: z.enum(['openfoodfacts', 'ai_photo', 'manual']),
  updatedAt: date,
});
const nutrition = nutritionSchema.optional(),
  source = z.enum(['store', 'web', 'none']);
const productImageUrl = z
  .string()
  .trim()
  .refine(
    (u) =>
      (/^https:\/\/\S+$/i.test(u) && u.length <= 2048) ||
      (/^data:image\/(jpeg|png|webp|gif);base64,[a-z0-9+/]+=*$/i.test(u) && u.length <= 200_000),
    'URL HTTPS o imagen válida requerida',
  )
  .optional();

export const priceBookSchema = z.object({
  ...record,
  name,
  brand: name.optional(),
  ean,
  plu,
  store: stores.default('exito'),
  aisle: aisles.default('otros'),
  unit: units.default('und'),
  packageSize: z.number().finite().positive().optional(),
  onlinePriceCop: cop.optional(),
  listPriceCop: cop.optional(),
  onlinePriceUpdatedAt: date.optional(),
  exitoUrl: z.string().url().optional(),
  imageUrl: productImageUrl,
  imageThumbUrl: productImageUrl,
  confirmedStorePriceCop: cop.optional(),
  confirmedStorePriceAt: date.optional(),
  nutrition,
  priceHistory: z
    .array(z.object({ priceCop: cop, source: z.enum(['store', 'web']), date }))
    .max(12)
    .default([]),
});
export const ingredientSubstitutionSchema = z.object({
  name,
  ratio: z.number().positive().max(20).optional(),
  amountText: z.string().trim().min(1).max(80).optional(),
  note: z.string().trim().min(1).max(180).optional(),
  durationDeltaSeconds: z.number().int().min(-3600).max(3600).optional(),
  lowSodium: z.boolean().optional(),
});

export const ingredientSchema = z.object({
  id: id.optional(),
  name,
  quantity: z.number().positive().max(100000).default(1),
  unit: units.default('und'),
  recipeQuantity: z.number().positive().max(100000).optional(),
  recipeUnit: recipeUnits.optional(),
  pantryStaple: z.boolean().optional(),
  substitutions: z.array(ingredientSubstitutionSchema).max(6).optional(),
  aisle: aisles.default('otros'),
  estimatedPriceCop: cop.optional(),
  listPriceCop: cop.optional(),
  note: name.optional(),
  lowSodiumSwap: name.optional(),
  ean,
  plu,
  brand: name.optional(),
  packageSize: z.number().finite().positive().optional(),
  store: stores.optional(),
  imageUrl: productImageUrl,
  imageThumbUrl: productImageUrl,
});
const linked = ingredientSchema.extend({ priceBookId: id.optional() });

export const ACTIVE_COOK_SESSION_ID = 'active-cook';

export const cookTrackColorSchema = z.enum(['sage', 'amber', 'sky', 'terracotta', 'plum', 'slate']);

export const cookHeatSchema = z.enum([
  'bajo',
  'medio-bajo',
  'medio',
  'medio-alto',
  'alto',
  'horno',
  'airfryer',
  'frio',
]);

export const cookTrackSchema = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(60),
  color: cookTrackColorSchema.optional(),
});

export const cookStepReminderSchema = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    atSeconds: z.number().int().min(1).max(86400).optional(),
    beforeEndSeconds: z.number().int().min(1).max(86400).optional(),
    message: z.string().trim().min(1).max(200),
    speak: z.boolean().optional(),
  })
  .refine((r) => r.atSeconds != null || r.beforeEndSeconds != null, {
    message: 'Reminder requires atSeconds or beforeEndSeconds',
  });

export const stepIngredientRefSchema = z
  .object({
    ingredientId: z.string().trim().min(1).max(128).optional(),
    name: z.string().trim().min(1).max(160).optional(),
    quantity: z.number().positive().max(100000).optional(),
    unit: recipeUnits.optional(),
    fraction: z.number().positive().max(1).optional(),
    note: z.string().trim().min(1).max(100).optional(),
  })
  .refine((r) => Boolean(r.ingredientId || r.name), {
    message: 'Ingredient reference requires ingredientId or name',
  });

export const stepTroubleshootingSchema = z.object({
  issue: z.string().trim().min(1).max(100),
  fix: z.string().trim().min(1).max(220),
});

const cookFoodSchema = z.enum([
    'water', 'milk', 'sauce', 'oil', 'greens', 'tomato', 'carrot', 'onion', 'potato', 'mushroom',
    'chicken', 'fish', 'meat', 'egg', 'beans', 'rice', 'pasta', 'dough', 'bread', 'cheese',
    'fruit', 'chocolate', 'batter',
  ]);

// Only absolute vector commands inside a small local drawing area.
function isCookPath(value: string) {
  if (!/^[MLQCZ0-9. ,\-]+$/.test(value) || /,\s*(?:,|[MLQCZ]|$)|[MLQCZ]\s*,/.test(value)) return false;
  const tokens = value.match(/[MLQCZ]|-?\d+(?:\.\d+)?/g);
  if (!tokens || tokens[0] !== 'M' || tokens.join('') !== value.replace(/[ ,]/g, '')) return false;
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

const cookPaint = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const cookShape = z.object({
  path: z.string().max(384).refine(isCookPath, 'Use absolute M L Q C Z with coordinates from -25 to 25'),
  fill: z.union([cookPaint, z.literal('none')]),
  stroke: cookPaint.optional(),
  width: z.number().min(.2).max(5).optional(),
}).strict();

export const cookLayerSchema = z.object({
  object: z.enum([...cookFoodSchema.options, 'hand', 'spoon', 'knife', 'salt', 'bubble', 'steam', 'drawing']),
  shapes: z.array(cookShape).min(1).max(12).optional(),
  easing: z.enum(['linear', 'smooth', 'snap']).optional(),
  frames: z.array(z.object({
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
    turn: z.number().min(-360).max(360).optional(),
    size: z.number().min(0.2).max(1.5).optional(),
    opacity: z.number().min(0).max(1).optional(),
  }).strict()).min(1).max(8),
}).strict();

export const cookShotSchema = z.object({
  action: z.enum([
    'rinse', 'slice', 'grate', 'peel', 'knead', 'roll', 'pour', 'season', 'whisk', 'mix',
    'blend', 'boil', 'simmer', 'steam', 'saute', 'sear', 'flip', 'bake', 'airFry',
    'drain', 'chill', 'rest', 'plate', 'serve', 'custom',
  ]),
  food: cookFoodSchema.optional(),
  seconds: z.number().min(2).max(12).optional(),
  surface: z.enum(['board', 'clear']).optional(),
  layers: z.array(cookLayerSchema).max(8).optional(),
  covered: z.boolean().optional(),
  vessel: z.enum(['bowl', 'pot', 'pan']).optional(),
  pace: z.enum(['gentle', 'regular', 'brisk']).optional(),
  hand: z.enum(['left', 'right', 'hidden']).optional(),
  finish: z.enum(['plain', 'golden', 'melted', 'foamy', 'bubbling']).optional(),
}).strict();

export const cookSceneSchema = cookShotSchema.extend({
  then: z.array(cookShotSchema).max(3).optional(),
}).superRefine((scene, ctx) => {
  [scene, ...(scene.then ?? [])].forEach((shot, index) => {
    shot.layers?.forEach((layer, i) => {
      if ((layer.object === 'drawing') !== Boolean(layer.shapes)) {
        ctx.addIssue({ code: 'custom', message: 'Only drawing requires shapes',
          path: [...(index ? ['then', index - 1] : []), 'layers', i, 'shapes'] });
      }
    });
    if (shot.action === 'custom' && !shot.layers?.length) {
      ctx.addIssue({ code: 'custom', message: 'Custom animations need at least one layer',
        path: index ? ['then', index - 1, 'layers'] : ['layers'] });
    }
  });
});

export type CookShot = z.infer<typeof cookShotSchema>;
export type CookLayer = z.infer<typeof cookLayerSchema>;
export type CookScene = z.infer<typeof cookSceneSchema>;

export const recipeStepSchema = z.object({
  id,
  title: z.string().trim().min(1).max(120).optional(),
  text: z.string().trim().min(1).max(600),
  ingredients: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
  ingredientRefs: z.array(stepIngredientRefSchema).max(20).optional(),
  troubleshooting: z.array(stepTroubleshootingSchema).max(5).optional(),
  scene: cookSceneSchema.optional(),
  visualCue: z.string().trim().min(1).max(300).optional(),
  tip: z.string().trim().min(1).max(240).optional(),
  durationMinutes: z.number().int().min(1).max(1440).optional(),
  durationSeconds: z.number().int().min(5).max(86400).optional(),
  track: z.string().trim().min(1).max(60).optional(),
  kind: z.enum(['active', 'passive', 'checkpoint']).optional(),
  parallelWith: z.array(z.string().trim().min(1).max(128)).max(12).optional(),
  dependsOn: z.array(z.string().trim().min(1).max(128)).max(12).optional(),
  timerLabel: z.string().trim().min(1).max(80).optional(),
  autoStartTimer: z.boolean().optional(),
  heat: cookHeatSchema.optional(),
  temperatureC: z.number().int().min(-30).max(400).optional(),
  rounds: z.number().int().min(2).max(12).optional(),
  roundLabel: z.string().trim().min(1).max(32).optional(),
  smartExtendSeconds: z.number().int().min(10).max(3600).optional(),
  reminders: z.array(cookStepReminderSchema).max(8).optional(),
});

export const cookTimerReminderSchema = z.object({
  id: z.string().trim().min(1).max(64),
  atElapsedMs: z.number().int().min(1000).max(86400000).optional(),
  beforeEndMs: z.number().int().min(1000).max(86400000).optional(),
  message: z.string().trim().min(1).max(200),
  speak: z.boolean().optional(),
  fired: z.boolean().optional(),
});

export const cookTimerSchema = z.object({
  id: z.string().trim().min(1).max(128),
  label: z.string().trim().min(1).max(120),
  endsAt: z.number().finite(),
  totalMs: z.number().finite().positive().optional(),
  initialDurationMs: z.number().finite().positive().optional(),
  extendedSeconds: z.number().int().min(-3600).max(14400).optional(),
  pausedRemainingMs: z.number().finite().nonnegative().optional(),
  stepId: id.optional(),
  track: z.string().trim().min(1).max(60).optional(),
  smartExtendSeconds: z.number().int().min(10).max(3600).optional(),
  roundCurrent: z.number().int().min(1).max(12).optional(),
  roundTotal: z.number().int().min(2).max(12).optional(),
  roundLabel: z.string().trim().min(1).max(32).optional(),
  reminders: z.array(cookTimerReminderSchema).max(8).optional(),
});

export const cookCoachMessageSchema = z.object({
  id: z.string().trim().min(1).max(128),
  text: z.string().trim().min(1).max(400),
  tone: z.enum(['info', 'warning', 'urgent', 'tip']).default('info'),
  speak: z.boolean().optional(),
  source: z.enum(['gemini', 'app', 'timer']).default('gemini'),
  createdAt: date,
  dismissedAt: date.optional(),
  actionTimerSeconds: z.number().int().min(5).max(86400).optional(),
  actionTimerLabel: z.string().trim().min(1).max(80).optional(),
  actionExtendTimerId: z.string().trim().min(1).max(128).optional(),
  actionStepId: id.optional(),
});

export const recipeEffortSchema = z.enum(['heavy_day', 'easy', 'normal', 'project']);
export const recipeMealTypeSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'meal_prep']);

export const recipeNutritionSummarySchema = z.object({
  proteinG: measure,
  sodiumMg: measure,
  calories: measure,
});

export const cookStepCalibrationSchema = z.object({
  stepId: id,
  lastDeltaSeconds: z.number().int().min(-3600).max(7200),
  streak: z.number().int().min(1).max(20).default(1),
  avgDeltaSeconds: z.number().int().min(-3600).max(7200),
  updatedAt: date,
});

export const cookHistoryEntrySchema = z.object({
  cookedAt: date,
  scale: z.number().positive().max(20).optional(),
  actualServings: z.number().positive().max(100).optional(),
  note: z.string().trim().min(1).max(240).optional(),
  stepDeltas: z
    .array(
      z.object({
        stepId: id,
        plannedSeconds: z.number().int().min(5).max(86400),
        actualSeconds: z.number().int().min(5).max(86400),
      }),
    )
    .max(20)
    .optional(),
});

export const cookActiveSwapSchema = z.object({
  originalName: name,
  replacementName: name,
  amountText: z.string().trim().min(1).max(80).optional(),
  ratio: z.number().positive().max(20).optional(),
  note: z.string().trim().min(1).max(180).optional(),
  durationDeltaSeconds: z.number().int().min(-3600).max(3600).optional(),
});

export const shoppingGroupSchema = z.object({
  ...record,
  name,
  description: name.optional(),
  icon: name.optional(),
  store: stores.optional(),
  kind: z.enum(['group', 'recipe']).optional(),
  servings: z.number().positive().max(100).optional(),
  prepMinutes: z.number().int().min(1).max(1440).optional(),
  activeMinutes: z.number().int().min(1).max(1440).optional(),
  cookMinutes: z.number().int().min(1).max(1440).optional(),
  restMinutes: z.number().int().min(1).max(4320).optional(),
  effort: recipeEffortSchema.optional(),
  mealType: recipeMealTypeSchema.optional(),
  onePan: z.boolean().optional(),
  equipment: z.array(z.string().trim().min(1).max(80)).max(16).optional(),
  nutritionPerServing: recipeNutritionSummarySchema.optional(),
  lastCookedAt: date.optional(),
  cookCount: z.number().int().nonnegative().optional(),
  cookHistory: z.array(cookHistoryEntrySchema).max(12).optional(),
  stepCalibrations: z.array(cookStepCalibrationSchema).max(40).optional(),
  tracks: z.array(cookTrackSchema).max(12).optional(),
  steps: z.array(recipeStepSchema).max(40).optional(),
  notes: z.string().trim().min(1).max(2000).optional(),
  items: z.array(linked),
});

export const cookSessionSchema = z.object({
  ...record,
  groupId: id.optional(),
  recipeName: name,
  scale: z.number().positive().max(20).default(1),
  status: z.enum(['idle', 'active', 'done']).default('active'),
  activeStepId: id.optional(),
  activeTrack: z.string().trim().min(1).max(60).optional(),
  completedStepIds: z.array(id).max(60).default([]),
  activeStepIds: z.array(id).max(24).default([]),
  timers: z.array(cookTimerSchema).max(24).default([]),
  coachMessages: z.array(cookCoachMessageSchema).max(30).default([]),
  tracks: z.array(cookTrackSchema).max(12).optional(),
  equipment: z.array(z.string().trim().min(1).max(80)).max(16).optional(),
  activeSwaps: z.array(cookActiveSwapSchema).max(16).optional(),
  adHocSteps: z.array(recipeStepSchema).max(40).optional(),
  adHocItems: z.array(linked).max(60).optional(),
  voiceEnabled: z.boolean().optional(),
  autoStartTimers: z.boolean().optional(),
  updatedBy: z.enum(['app', 'mcp']).optional(),
});
export const shoppingItemSchema = linked.extend({
  planId: id.optional(),
  id,
  store: stores.default('exito'),
  confirmedPriceCop: cop.optional(),
  priceSource: source.default('none'),
  inCart: z.boolean().default(false),
  nutrition,
  sourceGroupId: id.optional(),
  recipeTag: name.optional(),
  groupId: id.optional(),
  groupName: name.optional(),
});
export const shoppingListSchema = z.object({
  ...record,
  budgetCop: cop.optional(),
  items: z.array(shoppingItemSchema),
  processed: z.array(id).optional(),
  history: z.array(z.object({ date, totalCop: z.number(), items: z.array(shoppingItemSchema) })).optional(),
});
export const shoppingPreferencesSchema = z.object({
  preferredStore: stores.default('exito'),
  paymentMethods: z.array(name).default([]),
  telegramChannels: z
    .array(z.string().regex(/^\w{5,32}$/))
    .max(5)
    .default([]),
  careAboutSodium: z.boolean().default(true),
  strictSodium: z.boolean().optional(),
  proactiveAi: z.boolean().default(false),
  currency: z.enum(['COP', 'USD', 'EUR', 'MXN', 'ARS', 'CLP', 'PEN', 'GBP']).optional(),
  simpleList: z.boolean().optional(),
  defaultBudgetCop: cop.optional(),
  workerUrl: z.string().trim().url().optional(),
  inboxReadToken: z.string().min(1).optional(),
});
export const incomingSchema = z
  .object({
    action: z.enum(['add_items', 'replace_list', 'save_group', 'update_prices']),
    budgetCop: cop.optional(),
    note: name.optional(),
    groupName: name.optional(),
    items: z.array(ingredientSchema.strict()).min(1).max(100),
  })
  .strict()
  .refine((x) => x.action !== 'save_group' || !!x.groupName)
  .refine((x) => x.action !== 'update_prices' || x.items.every((i) => i.estimatedPriceCop != null));
export type RecipeUnit = z.infer<typeof recipeUnits>;
export type IngredientSubstitution = z.infer<typeof ingredientSubstitutionSchema>;
export type StepIngredientRef = z.infer<typeof stepIngredientRefSchema>;
export type StepTroubleshooting = z.infer<typeof stepTroubleshootingSchema>;
export type RecipeEffort = z.infer<typeof recipeEffortSchema>;
export type RecipeMealType = z.infer<typeof recipeMealTypeSchema>;
export type RecipeNutritionSummary = z.infer<typeof recipeNutritionSummarySchema>;
export type CookStepCalibration = z.infer<typeof cookStepCalibrationSchema>;
export type CookHistoryEntry = z.infer<typeof cookHistoryEntrySchema>;
export type CookActiveSwap = z.infer<typeof cookActiveSwapSchema>;
export type PriceBookEntry = z.infer<typeof priceBookSchema>;
export type CookTrackColor = z.infer<typeof cookTrackColorSchema>;
export type CookHeat = z.infer<typeof cookHeatSchema>;
export type CookTrack = z.infer<typeof cookTrackSchema>;
export type CookStepReminder = z.infer<typeof cookStepReminderSchema>;
export type CookTimerReminder = z.infer<typeof cookTimerReminderSchema>;
export type CookTimer = z.infer<typeof cookTimerSchema>;
export type CookCoachMessage = z.infer<typeof cookCoachMessageSchema>;
export type CookSession = z.infer<typeof cookSessionSchema>;
export type RecipeStep = z.infer<typeof recipeStepSchema>;
export type ShoppingListState = z.infer<typeof shoppingListSchema>;
export type ShoppingItem = z.infer<typeof shoppingItemSchema>;
export type ShoppingGroup = z.infer<typeof shoppingGroupSchema>;
export type ShoppingPreferences = z.infer<typeof shoppingPreferencesSchema>;
export type Incoming = z.infer<typeof incomingSchema>;
