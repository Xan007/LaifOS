import { z } from "zod";
import { civilDateSchema, idSchema, isoTimestampSchema, timeHmSchema } from "./common.ts";

const title = z.string().trim().min(1).max(100);
const metadata = { updatedAt: isoTimestampSchema, deletedAt: isoTimestampSchema.nullish() };
const date = civilDateSchema.refine(value => {
  const parsed = new Date(value);
  return Number.isFinite(+parsed) && parsed.toISOString().startsWith(value);
});

export const stageKindSchema = z.enum(["stage", "countdown"]);
export const stageVisualSchema = z.enum(["bar", "ring", "orb", "dots", "hourglass", "flip"]);

export const stageSchema = z.object({
  ...metadata,
  id: idSchema.refine(value => value !== "academic-term"),
  title,
  start: date,
  end: date,
  kind: stageKindSchema.optional(),
  repeat: z.object({
    unit: z.enum(["day", "week", "month", "year"]),
    every: z.number().int().min(1).max(999),
    until: date.optional(),
  }).optional(),
  visual: stageVisualSchema.optional(),
  colorHue: z.number().min(0).max(360).optional(),
  order: z.number().int().min(0).max(999).optional(),
}).refine(item => item.end >= item.start &&
  (!item.repeat?.until || item.repeat.until >= (item.kind === "countdown" ? item.end : item.start)));

export const academicTermSchema = z.object({
  ...metadata, id: z.literal("academic-term"), start: date, end: date,
  periods: z.array(z.object({ start: date, end: date })).min(1),
}).refine(term => term.periods.every((period, i) =>
  period.start >= term.start && period.end <= term.end && period.start <= period.end &&
  (i === 0 || term.periods[i - 1]!.end < period.start)
));

export type AcademicTerm = z.infer<typeof academicTermSchema>;
export type StageKind = z.infer<typeof stageKindSchema>;
export type StageVisual = z.infer<typeof stageVisualSchema>;
export const stageRecordSchema = z.union([academicTermSchema, stageSchema]);

export const classSlotSchema = z.object({
  id: idSchema, title, day: z.number().int().min(0).max(6),
  start: timeHmSchema, end: timeHmSchema,
  room: z.string().trim().max(100), teacher: z.string().trim().max(100),
}).refine(slot => slot.start < slot.end);

export const campusLinkSchema = z.object({
  id: idSchema, title,
  url: z.string().trim().max(2048).url().refine(value => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch { return false; }
  }),
});

export const campusSchema = z.object({
  ...metadata, id: z.enum(["campus-private", "campus-shared"]),
  classes: z.array(classSlotSchema), links: z.array(campusLinkSchema),
});

export type Campus = z.infer<typeof campusSchema>;
export type ClassSlot = z.infer<typeof classSlotSchema>;
export type CampusLink = z.infer<typeof campusLinkSchema>;
export type Stage = z.infer<typeof stageSchema>;
