import { timingSchema } from "./schedule.ts";
import { z } from "zod";
import { civilDateSchema, idSchema, isoTimestampSchema, timeHmSchema } from "./common.ts";

export const habitTypeSchema = z.enum(["positive", "negative", "dual"]);
export const habitScheduleSchema = z.enum(["free", "weekly"]);
export const habitSpeciesSchema = z.enum(["oak", "willow", "cherry", "olive", "cypress", "poplar"]);

export const habitRootSchema = z.object({
  id: idSchema,
  kind: z.enum(["friction", "experiment"]),
  text: z.string().trim().min(1).max(1000),
  status: z.enum(["active", "crossed", "working"]),
  parentId: idSchema.optional(),
  createdAt: isoTimestampSchema,
});

export type HabitRoot = z.infer<typeof habitRootSchema>;
export const habitAnchorSchema = z.string().trim().min(1).max(160);
const hue = z.number().min(0).max(360);

export const habitGenerationSchema = z.object({
  id: idSchema,
  species: habitSpeciesSchema,
  fullLeafHue: hue,
  minimalLeafHue: hue,
  /** Inclusive civil date (YYYY-MM-DD) of the last leaf belonging to this generation. */
  completedDate: civilDateSchema,
  completedAt: isoTimestampSchema,
  leafCount: z.number().int().min(1),
  fullCount: z.number().int().min(0),
  minimalCount: z.number().int().min(0),
  note: z.string().trim().max(240).optional(),
});
export type HabitGeneration = z.infer<typeof habitGenerationSchema>;

export function normalizeHabitAnchors(
  input?: string | readonly string[],
): string[] | undefined {
  if (input === undefined) return undefined;
  const items = typeof input === "string" ? [input] : input;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const trimmed = raw.trim().slice(0, 160);
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(trimmed);
    if (out.length === 3) break;
  }
  return out.length > 0 ? out : undefined;
}

export const habitBurnedLeafSchema = z.object({
  id: idSchema,
  /** Monday YYYY-MM-DD of the closed week that missed its quota. */
  weekStart: civilDateSchema,
  /** Civil date YYYY-MM-DD of the oldest leaf burned from the canopy. */
  burnedDate: civilDateSchema,
  burnedAt: isoTimestampSchema,
  completed: z.number().int().min(0).max(7),
  target: z.number().int().min(1).max(7),
  reason: z.string().trim().max(240),
});
export type HabitBurnedLeaf = z.infer<typeof habitBurnedLeafSchema>;

export const habitTrainingLinkSchema = z.object({
  mode: z.enum(["any", "routine", "cardio"]),
  templateId: idSchema.optional(),
  familyId: idSchema.optional(),
});
export type HabitTrainingLink = z.infer<typeof habitTrainingLinkSchema>;

export const habitSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(160),
  type: habitTypeSchema,
  successDefinition: z.string().max(240).optional(),
  minimalDefinition: z.string().max(240).optional(),
  contextNote: z.string().max(400).optional(),
  whyWant: z.array(habitAnchorSchema).max(3).optional(),
  whyAvoid: z.array(habitAnchorSchema).max(3).optional(),
  species: habitSpeciesSchema.optional(),
  fullLeafHue: hue.optional(),
  minimalLeafHue: hue.optional(),
  generations: z.array(habitGenerationSchema).max(60).optional(),
  roots: z.array(habitRootSchema).optional(),
  positiveLabel: z.string().max(100).optional(),
  negativeLabel: z.string().max(100).optional(),
  schedule: habitScheduleSchema,
  timing: timingSchema.optional(),
  /** Flexible minimum days per week (1..7, where 7 = daily). Null/undefined = free rhythm. */
  weeklyTarget: z.number().int().min(1).max(7).nullable().optional(),
  /** Monday YYYY-MM-DD of a week explicitly paused to protect the tree without guilt. */
  pausedWeekStart: civilDateSchema.nullable().optional(),
  /** Explicit automatic bridge with Entreno sessions. */
  linkedTraining: habitTrainingLinkSchema.nullable().optional(),
  /** Auditable burned-leaf events when a weekly quota closed unmet (never harms trunk/stages). */
  burnedLeaves: z.array(habitBurnedLeafSchema).max(60).optional(),
  /** Last closed week Monday YYYY-MM-DD already checked for burn consequence. */
  lastQuotaCheckWeek: civilDateSchema.nullable().optional(),
  /** Weekday indices (0 = Monday .. 6 = Sunday) when schedule === "weekly". */
  daysOfWeek: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  /** Optional gentle reminder time in HH:mm format. */
  reminderTime: timeHmSchema.nullable().optional(),
  pinnedToToday: z.boolean(),
  paused: z.boolean(),
  order: z.number().int().min(0),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});

export const habitLogSchema = z.object({
  id: idSchema,
  habitId: idSchema,
  leafType: z.enum(["full", "minimal"]).optional(),
  note: z.string().trim().max(240).regex(/^[^\r\n]*$/).optional(),
  slotId: z.string().min(1).max(64).optional(),
  pendingReview: z.boolean().optional(),
  frictionNote: z.string().max(1000).optional(),
  date: civilDateSchema,
  positiveCount: z.number().int().min(0),
  negativeCount: z.number().int().min(0),
  updatedAt: isoTimestampSchema,
});

export type HabitType = z.infer<typeof habitTypeSchema>;
export type HabitSchedule = z.infer<typeof habitScheduleSchema>;
export type Habit = z.infer<typeof habitSchema>;
export type HabitLog = z.infer<typeof habitLogSchema>;

export function dailyLeaf(log: Pick<HabitLog, "positiveCount" | "leafType">) {
  return log.positiveCount > 0 ? log.leafType ?? "full" : undefined;
}

export function countLeaves(logs: readonly HabitLog[]) {
  const days = new Map<string, "full" | "minimal">();
  for (const log of logs) {
    const leaf = dailyLeaf(log);
    const key = JSON.stringify([log.habitId, log.date]);
    if (leaf && days.get(key) !== "full") days.set(key, leaf);
  }
  const counts = { full: 0, minimal: 0 };
  for (const leaf of days.values()) counts[leaf]++;
  return counts;
}

export function setRootStatus(roots: HabitRoot[], id: string, status: HabitRoot["status"]) {
  return roots.map(root => root.id === id ? { ...root, status } : root);
}
