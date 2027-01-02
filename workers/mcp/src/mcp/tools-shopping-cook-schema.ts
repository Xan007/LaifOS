import {
  aisles,
  cookActiveSwapSchema,
  cookHeatSchema,
  cookSceneSchema,
  cookTrackColorSchema,
  stepIngredientRefSchema,
  stepTroubleshootingSchema,
  stores,
  units,
} from "@laifos/core";
import { sceneInput } from "./cook-scene.ts";
import { z } from "zod";

const stepReminderInput = z
  .object({
    id: z.string().trim().min(1).max(64).optional(),
    atSeconds: z.number().int().min(1).max(86400).optional(),
    beforeEndSeconds: z.number().int().min(1).max(86400).optional(),
    message: z.string().trim().min(1).max(200),
    speak: z.boolean().optional(),
  })
  .refine((r) => r.atSeconds != null || r.beforeEndSeconds != null, {
    message: "Reminder requires atSeconds or beforeEndSeconds",
  });

const trackInput = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(60),
  color: cookTrackColorSchema.optional(),
});

export const liveStepInput = z.object({
  id: z.string().min(1).max(128).optional(),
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
  kind: z.enum(["active", "passive", "checkpoint"]).optional(),
  parallelWith: z.array(z.string().trim().min(1).max(128)).max(12).optional(),
  dependsOn: z.array(z.string().trim().min(1).max(128)).max(12).optional(),
  timerLabel: z.string().trim().min(1).max(80).optional(),
  autoStartTimer: z.boolean().optional(),
  heat: cookHeatSchema.optional(),
  temperatureC: z.number().int().min(-30).max(400).optional(),
  rounds: z.number().int().min(2).max(12).optional(),
  roundLabel: z.string().trim().min(1).max(32).optional(),
  smartExtendSeconds: z.number().int().min(10).max(3600).optional(),
  reminders: z.array(stepReminderInput).max(8).optional(),
});

const patchStepInput = liveStepInput.partial().extend({
  clearScene: z.boolean().optional(),
  id: z.string().min(1).max(128),
}).refine((patch) => !(patch.scene && patch.clearScene), "Choose scene or clearScene");

const startTimerInput = z.object({
  id: z.string().min(1).max(128).optional(),
  label: z.string().trim().min(1).max(120),
  seconds: z.number().int().min(5).max(86400),
  stepId: z.string().min(1).max(128).optional(),
  track: z.string().trim().min(1).max(60).optional(),
  smartExtendSeconds: z.number().int().min(10).max(3600).optional(),
  rounds: z.number().int().min(2).max(12).optional(),
  roundLabel: z.string().trim().min(1).max(32).optional(),
  reminders: z.array(stepReminderInput).max(8).optional(),
});

const extendTimerInput = z
  .object({
    timerId: z.string().min(1).max(128).optional(),
    label: z.string().trim().min(1).max(120).optional(),
    deltaSeconds: z.number().int().min(-3600).max(14400),
  })
  .refine((x) => Boolean(x.timerId || x.label), { message: "timerId or label required" });

const pushMessageInput = z.object({
  text: z.string().trim().min(1).max(400),
  tone: z.enum(["info", "warning", "urgent", "tip"]).default("info"),
  speak: z.boolean().default(true),
  actionTimerSeconds: z.number().int().min(5).max(86400).optional(),
  actionTimerLabel: z.string().trim().min(1).max(80).optional(),
  actionExtendTimerId: z.string().trim().min(1).max(128).optional(),
  actionStepId: z.string().trim().min(1).max(128).optional(),
});

const adHocItemInput = z.object({
  name: z.string().trim().min(1).max(160),
  quantity: z.number().positive().max(100000).default(1),
  unit: units.default("und"),
  aisle: aisles.default("otros"),
  store: stores.optional(),
});

export const cookLiveArgs = z.object({
  action: z.enum(["get", "start", "update", "finish"]).default("get"),
  groupId: z.string().min(1).max(128).optional(),
  recipeName: z.string().trim().min(1).max(160).optional(),
  scale: z.number().positive().max(20).optional(),
  saveAsRecipe: z.boolean().optional(),
  tracks: z.array(trackInput).max(12).optional(),
  equipment: z.array(z.string().trim().min(1).max(80)).max(16).optional(),
  applySwaps: z.array(cookActiveSwapSchema).max(16).optional(),
  actualServings: z.number().positive().max(100).optional(),
  note: z.string().trim().min(1).max(240).optional(),
  applyCalibrations: z.boolean().optional(),
  steps: z.array(liveStepInput).max(40).optional(),
  items: z.array(adHocItemInput).max(60).optional(),
  activeStepId: z.string().min(1).max(128).optional(),
  setActiveStepId: z.string().min(1).max(128).optional(),
  activeTrack: z.string().trim().min(1).max(60).optional(),
  setActiveTrack: z.string().trim().min(1).max(60).optional(),
  completeStepIds: z.array(z.string().min(1).max(128)).max(40).optional(),
  uncompleteStepIds: z.array(z.string().min(1).max(128)).max(40).optional(),
  activeStepIds: z.array(z.string().min(1).max(128)).max(24).optional(),
  startTimers: z.array(startTimerInput).max(12).optional(),
  pauseTimerIds: z.array(z.string().min(1).max(128)).max(12).optional(),
  resumeTimerIds: z.array(z.string().min(1).max(128)).max(12).optional(),
  removeTimerIds: z.array(z.string().min(1).max(128)).max(12).optional(),
  extendTimers: z.array(extendTimerInput).max(12).optional(),
  pushMessages: z.array(pushMessageInput).max(6).optional(),
  patchSteps: z.array(patchStepInput).max(20).optional(),
  addSteps: z.array(liveStepInput).max(20).optional(),
  setVoiceEnabled: z.boolean().optional(),
  setAutoStartTimers: z.boolean().optional(),
});

export type CookLiveArgs = z.infer<typeof cookLiveArgs>;

const stepSchemaProps = {
  id: { type: "string" },
  title: { type: "string" },
  text: { type: "string" },
  ingredients: { type: "array", items: { type: "string" } },
  scene: sceneInput,
  visualCue: { type: "string" },
  tip: { type: "string" },
  durationMinutes: { type: "integer", minimum: 1, maximum: 1440 },
  durationSeconds: { type: "integer", minimum: 5, maximum: 86400 },
  track: { type: "string" },
  kind: { type: "string", enum: ["active", "passive", "checkpoint"] },
  parallelWith: { type: "array", items: { type: "string" } },
  dependsOn: { type: "array", items: { type: "string" } },
  timerLabel: { type: "string" },
  autoStartTimer: { type: "boolean" },
};

const reminderItemSchema = {
  type: "object",
  required: ["message"],
  properties: {
    atSeconds: { type: "integer", minimum: 1 },
    beforeEndSeconds: { type: "integer", minimum: 1 },
    message: { type: "string" },
    speak: { type: "boolean" },
  },
};

export const COOK_LIVE_INPUT_SCHEMA = {
  type: "object",
  required: ["action"],
  properties: {
    action: { type: "string", enum: ["get", "start", "update", "finish"] },
    groupId: { type: "string" },
    recipeName: { type: "string" },
    scale: { type: "number" },
    saveAsRecipe: { type: "boolean" },
    tracks: {
      type: "array",
      items: {
        type: "object",
        required: ["id", "label"],
        properties: { id: { type: "string" }, label: { type: "string" }, color: { type: "string", enum: ["sage", "amber", "sky", "terracotta", "plum", "slate"] } },
      },
    },
    equipment: { type: "array", items: { type: "string" } },
    applySwaps: {
      type: "array",
      items: {
        type: "object",
        required: ["originalName", "replacementName"],
        properties: {
          originalName: { type: "string" }, replacementName: { type: "string" }, amountText: { type: "string" },
          ratio: { type: "number" }, note: { type: "string" }, durationDeltaSeconds: { type: "integer" },
        },
      },
    },
    actualServings: { type: "number" },
    note: { type: "string" },
    applyCalibrations: { type: "boolean" },
    steps: {
      type: "array",
      items: { type: "object", required: ["text"], properties: { ...stepSchemaProps, reminders: { type: "array", items: reminderItemSchema } } },
    },
    items: {
      type: "array",
      items: {
        type: "object",
        required: ["name"],
        properties: {
          name: { type: "string" }, quantity: { type: "number" },
          unit: { type: "string", enum: ["und", "g", "kg", "ml", "l", "paq"] },
          aisle: { type: "string", enum: ["proteinas", "frutas_verduras", "despensa", "lacteos", "bebidas", "aseo", "panaderia", "otros"] },
          store: { type: "string", enum: ["exito", "ara", "d1", "fruver", "otro"] },
        },
      },
    },
    activeStepId: { type: "string" },
    activeTrack: { type: "string" },
    completeStepIds: { type: "array", items: { type: "string" } },
    uncompleteStepIds: { type: "array", items: { type: "string" } },
    activeStepIds: { type: "array", items: { type: "string" } },
    startTimers: {
      type: "array",
      items: {
        type: "object",
        required: ["label", "seconds"],
        properties: {
          id: { type: "string" }, label: { type: "string" },
          seconds: { type: "integer", minimum: 5, maximum: 86400 },
          stepId: { type: "string" }, track: { type: "string" },
          smartExtendSeconds: { type: "integer", minimum: 10, maximum: 3600 },
          rounds: { type: "integer", minimum: 2, maximum: 12 },
          roundLabel: { type: "string" },
          reminders: { type: "array", items: reminderItemSchema },
        },
      },
    },
    pauseTimerIds: { type: "array", items: { type: "string" } },
    resumeTimerIds: { type: "array", items: { type: "string" } },
    removeTimerIds: { type: "array", items: { type: "string" } },
    extendTimers: {
      type: "array",
      items: { type: "object", required: ["deltaSeconds"], properties: { timerId: { type: "string" }, label: { type: "string" }, deltaSeconds: { type: "integer" } } },
    },
    pushMessages: {
      type: "array",
      items: {
        type: "object",
        required: ["text"],
        properties: {
          text: { type: "string" }, tone: { type: "string", enum: ["info", "warning", "urgent", "tip"] },
          speak: { type: "boolean" }, actionTimerSeconds: { type: "integer", minimum: 5, maximum: 86400 },
          actionTimerLabel: { type: "string" }, actionExtendTimerId: { type: "string" }, actionStepId: { type: "string" },
        },
      },
    },
    patchSteps: {
      type: "array",
      items: { type: "object", required: ["id"], properties: { ...stepSchemaProps, clearScene: { type: "boolean", description: "Quita la animación personalizada y recupera la automática." } } },
    },
    addSteps: { type: "array", items: { type: "object", required: ["text"], properties: stepSchemaProps } },
    setVoiceEnabled: { type: "boolean" },
    setAutoStartTimers: { type: "boolean" },
  },
};
