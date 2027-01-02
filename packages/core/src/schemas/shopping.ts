import { z } from 'zod';
import { idSchema as id, isoTimestampSchema as date } from './common.ts';
import {
  cookActiveSwapSchema,
  cookCoachMessageSchema,
  cookHistoryEntrySchema,
  cookStepCalibrationSchema,
  cookTimerSchema,
  cookTrackSchema,
  recipeEffortSchema,
  recipeMealTypeSchema,
  recipeNutritionSummarySchema,
  recipeStepSchema,
  recipeUnits,
} from './cook-session.ts';

export * from './cook-scene.ts';
export * from './cook-session.ts';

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
export const cop = z.number().int().min(0).max(999999999);

const name = z.string().trim().min(1).max(160);
const plu = z.string().trim().min(1).max(32).optional();
const ean = z
  .string()
  .regex(/^(?:\d{8}|\d{12,14})$/)
  .optional();
const record = { id, updatedAt: date.optional(), deletedAt: date.nullish() };
const measure = z.number().finite().nonnegative().optional();
const source = z.enum(['store', 'web', 'none']);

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

const nutrition = nutritionSchema.optional();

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

export type IngredientSubstitution = z.infer<typeof ingredientSubstitutionSchema>;
export type PriceBookEntry = z.infer<typeof priceBookSchema>;
export type CookSession = z.infer<typeof cookSessionSchema>;
export type ShoppingListState = z.infer<typeof shoppingListSchema>;
export type ShoppingItem = z.infer<typeof shoppingItemSchema>;
export type ShoppingGroup = z.infer<typeof shoppingGroupSchema>;
export type ShoppingPreferences = z.infer<typeof shoppingPreferencesSchema>;
export type Incoming = z.infer<typeof incomingSchema>;
