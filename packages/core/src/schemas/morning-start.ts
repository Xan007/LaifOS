import { z } from "zod";
import { idSchema, isoTimestampSchema } from "./common.ts";

export const morningStepTemplateSchema = z.object({
  id: idSchema,
  label: z.string().trim().min(1).max(120),
  hint: z.string().trim().max(140).optional(),
  minutes: z.number().int().min(1).max(15).optional(),
  rescue: z.boolean().optional(),
});

export type MorningStepTemplate = z.infer<typeof morningStepTemplateSchema>;

export const DEFAULT_MORNING_STEPS: MorningStepTemplate[] = [
  { id: "water", label: "Tomar un vaso de agua", rescue: true },
  { id: "feet", label: "Poner los pies en el suelo", rescue: true },
  {
    id: "priority",
    label: "Elegir una sola cosa para hoy",
    hint: "Lo demás puede esperar.",
    rescue: false,
  },
];

export const morningStartSettingsSchema = z.object({
  enabled: z.boolean().default(true),
  guided: z.boolean().optional(),
  spokenGreeting: z.boolean().optional(),
  windowEndHour: z.number().int().min(6).max(15).default(13),
  steps: z.array(morningStepTemplateSchema).min(2).max(4).default(DEFAULT_MORNING_STEPS),
});

export const morningStartStepStatusSchema = z.enum(["pending", "done", "skipped"]);

export const morningStartStepSchema = morningStepTemplateSchema.extend({
  status: morningStartStepStatusSchema.default("pending"),
  completedAt: isoTimestampSchema.nullable().optional(),
});

export const morningStartNoteSchema = z.object({
  text: z.string().trim().min(1).max(200),
  source: z.enum(["mcp", "user"]).default("mcp"),
  updatedAt: isoTimestampSchema,
});

export const morningStartModeSchema = z.enum(["normal", "rescue"]);

export const morningStartStatusSchema = z.enum(["pending", "in_progress", "completed", "dismissed"]);

export const MORNING_VOICE_ID = "morning-voice-week";
export const morningVoiceWeekSchema = z.object({
  start: z.string().date(),
  lines: z.array(z.string().trim().min(1).max(115).regex(/^[^\r\n]+$/)).length(7),
  approvedRoute: z.string().max(1500).optional(),
});
export type MorningVoiceWeek = z.infer<typeof morningVoiceWeekSchema>;

export const morningStartDaySchema = z.object({
  id: idSchema,
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: morningStartStatusSchema.default("pending"),
  mode: morningStartModeSchema.default("normal"),
  steps: z.array(morningStartStepSchema).max(6),
  voiceWeek: morningVoiceWeekSchema.optional(),
  freeUntil: z.string().datetime().optional(),
  appliedRevision: z.string().optional(),
  note: morningStartNoteSchema.nullable().optional(),
  startedAt: isoTimestampSchema.nullable().optional(),
  completedAt: isoTimestampSchema.nullable().optional(),
  dismissedAt: isoTimestampSchema.nullable().optional(),
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});

export type MorningStartSettings = z.infer<typeof morningStartSettingsSchema>;
export type MorningStartStepStatus = z.infer<typeof morningStartStepStatusSchema>;
export type MorningStartStep = z.infer<typeof morningStartStepSchema>;
export type MorningStartNote = z.infer<typeof morningStartNoteSchema>;
export type MorningStartMode = z.infer<typeof morningStartModeSchema>;
export type MorningStartStatus = z.infer<typeof morningStartStatusSchema>;
export type MorningStartDay = z.infer<typeof morningStartDaySchema>;

export function morningStartRecordId(date: string): string {
  return `morning-start-${date}`;
}

export function resolveActiveMorningSteps(
  steps: readonly MorningStartStep[],
  mode: MorningStartMode,
): MorningStartStep[] {
  if (mode !== "rescue") return [...steps];
  const rescue = steps.filter((step) => step.rescue === true);
  return rescue.length > 0 ? rescue : steps.slice(0, 2);
}

export function deriveMorningStatus(
  steps: readonly MorningStartStep[],
  mode: MorningStartMode,
  currentStatus: MorningStartStatus,
): MorningStartStatus {
  if (currentStatus === "dismissed") return "dismissed";
  const active = resolveActiveMorningSteps(steps, mode);
  if (active.length > 0 && active.every((step) => step.status === "done" || step.status === "skipped")) {
    return "completed";
  }
  if (steps.some((step) => step.status === "done" || step.status === "skipped")) {
    return "in_progress";
  }
  return "pending";
}

export function seedMorningDay(
  date: string,
  templates: readonly MorningStepTemplate[],
  nowIso: string,
): MorningStartDay {
  const source = templates.length > 0 ? templates : DEFAULT_MORNING_STEPS;
  return {
    id: morningStartRecordId(date),
    date,
    status: "pending",
    mode: "normal",
    steps: source.slice(0, 4).map((tpl) => ({
      ...tpl,
      status: "pending",
      completedAt: null,
    })),
    note: null,
    startedAt: null,
    completedAt: null,
    dismissedAt: null,
    updatedAt: nowIso,
    deletedAt: null,
  };
}
