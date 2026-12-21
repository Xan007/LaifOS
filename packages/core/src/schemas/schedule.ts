import { z } from "zod";

const date = z.string().date();
const count = z.number().int().min(1);
const repeatSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("quota"),
    period: z.enum(["week", "month"]),
    times: count.max(99),
  }),
  z.object({
    kind: z.literal("interval"),
    unit: z.enum(["day", "week", "month"]),
    every: count.max(999),
    anchor: date,
  }),
  z.object({
    kind: z.literal("weekdays"),
    days: z.array(z.number().int().min(0).max(6)).min(1).max(7),
  }),
]);

export const timingSchema = z.object({
  start: date.optional(),
  until: date.optional(),
  repeat: repeatSchema.optional(),
  paused: z.boolean().optional(),
  resumeOn: date.optional(),
}).refine(value => !value.start || !value.until || value.start <= value.until);

export const progressFields = {
  timing: timingSchema.optional(),
  completions: z.array(date).optional(),
};

export type Timing = z.infer<typeof timingSchema>;
export type RepeatRule = z.infer<typeof repeatSchema>;
