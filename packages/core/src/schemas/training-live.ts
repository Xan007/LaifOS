import { z } from "zod";
import { idSchema } from "./common.ts";

export const LIVE_WORKOUT_ID = "training-live";
export const LIVE_EDITS_ID = "training-live-edits";

const liveRestStateSchema = z.object({
  remainingSeconds: z.number().int().min(0).max(3600),
  totalSeconds: z.number().int().min(0).max(3600),
  paused: z.boolean(),
});

const liveRestCommandSchema = z.object({
  id: z.string().uuid(),
  action: z.enum(["start", "skip", "pause", "resume", "adjust"]),
  seconds: z.number().int().min(-600).max(600).optional(),
});
export type LiveRestCommand = z.infer<typeof liveRestCommandSchema>;

const liveCoachMessageSchema = z.object({
  id: z.string().uuid(),
  text: z.string().trim().min(1).max(240),
});
export type LiveCoachMessage = z.infer<typeof liveCoachMessageSchema>;

const liveFrameSchema = z.object({
  templateName: z.string().max(120).optional(),
  executionStyle: z.enum(["sets", "circuit"]).optional(),
  focus: z.number().int().nonnegative(),
  rest: liveRestStateSchema.nullable().optional(),
  restCommand: liveRestCommandSchema.optional(),
  coachMessage: liveCoachMessageSchema.optional(),
  items: z.array(z.object({
    exerciseId: idSchema,
    name: z.string().max(120),
    mode: z.enum(["hold", "reps"]),
    restSeconds: z.number().int().min(0).max(600),
    effort: z.enum(["easy", "target", "failure"]).optional(),
    sets: z.array(z.object({
      repsOrSec: z.number().int().min(0).max(3600),
      completed: z.boolean(),
    })).max(100),
  })).max(100),
});
export type LiveFrame = z.infer<typeof liveFrameSchema>;

// Separate writers so an offline phone cannot overwrite an unseen MCP edit.
export const liveWorkoutSchema = z.object({
  id: z.enum([LIVE_WORKOUT_ID, LIVE_EDITS_ID]),
  startedAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  revision: z.string().uuid(),
  acknowledged: z.string().uuid().optional(),
  frame: liveFrameSchema.nullable(),
  base: liveFrameSchema.optional(),
});
export type LiveWorkout = z.infer<typeof liveWorkoutSchema>;

export function mergeLiveFrame(local: LiveFrame, base: LiveFrame, remote: LiveFrame): LiveFrame {
  const sameOrder = local.items.length === base.items.length &&
    local.items.every((item, i) => item.exerciseId === base.items[i]?.exerciseId);
  if (!sameOrder) return local;
  const executionStyle =
    local.executionStyle === base.executionStyle && remote.executionStyle !== base.executionStyle
      ? remote.executionStyle
      : local.executionStyle;
  return {
    ...local,
    ...(executionStyle ? { executionStyle } : {}),
    ...(remote.restCommand ? { restCommand: remote.restCommand } : {}),
    ...(remote.coachMessage ? { coachMessage: remote.coachMessage } : {}),
    focus: local.focus === base.focus && local.items[remote.focus] ? remote.focus : local.focus,
    items: local.items.map((item, i) => {
      const before = base.items[i]!;
      const next = remote.items[i];
      if (!next || next.exerciseId !== item.exerciseId) return item;
      const mergedSets = item.sets.map((set, j) => {
        const prev = before.sets[j];
        const edit = next.sets[j];
        return prev && edit && prev.completed === set.completed && prev.repsOrSec === set.repsOrSec ? edit : set;
      });
      if (next.sets.length > before.sets.length) {
        mergedSets.push(...next.sets.slice(before.sets.length));
      }
      const effort = item.effort === before.effort && next.effort !== before.effort ? next.effort : item.effort;
      return {
        ...item,
        restSeconds: item.restSeconds === before.restSeconds ? next.restSeconds : item.restSeconds,
        ...(effort !== undefined ? { effort } : {}),
        sets: mergedSets.slice(0, 30),
      };
    }),
  };
}

export function pendingLiveEdit(state: LiveWorkout, edit?: LiveWorkout | null) {
  return edit && edit.startedAt === state.startedAt && edit.revision !== state.acknowledged &&
    edit.base && edit.frame ? { revision: edit.revision, base: edit.base, frame: edit.frame } : null;
}
