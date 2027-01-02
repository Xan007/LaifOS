import { z } from 'zod';
import { idSchema as id, isoTimestampSchema as date } from './common.ts';
import { cookSceneSchema } from './cook-scene.ts';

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

const name = z.string().trim().min(1).max(160);
const measure = z.number().finite().nonnegative().optional();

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

export type RecipeUnit = z.infer<typeof recipeUnits>;
export type StepIngredientRef = z.infer<typeof stepIngredientRefSchema>;
export type StepTroubleshooting = z.infer<typeof stepTroubleshootingSchema>;
export type RecipeEffort = z.infer<typeof recipeEffortSchema>;
export type RecipeMealType = z.infer<typeof recipeMealTypeSchema>;
export type RecipeNutritionSummary = z.infer<typeof recipeNutritionSummarySchema>;
export type CookStepCalibration = z.infer<typeof cookStepCalibrationSchema>;
export type CookHistoryEntry = z.infer<typeof cookHistoryEntrySchema>;
export type CookActiveSwap = z.infer<typeof cookActiveSwapSchema>;
export type CookTrackColor = z.infer<typeof cookTrackColorSchema>;
export type CookHeat = z.infer<typeof cookHeatSchema>;
export type CookTrack = z.infer<typeof cookTrackSchema>;
export type CookStepReminder = z.infer<typeof cookStepReminderSchema>;
export type CookTimerReminder = z.infer<typeof cookTimerReminderSchema>;
export type CookTimer = z.infer<typeof cookTimerSchema>;
export type CookCoachMessage = z.infer<typeof cookCoachMessageSchema>;
export type RecipeStep = z.infer<typeof recipeStepSchema>;
