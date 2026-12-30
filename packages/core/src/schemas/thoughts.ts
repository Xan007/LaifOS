import { z } from "zod";
import { idSchema, isoTimestampSchema } from "./common.ts";

export const thoughtRereadModeSchema = z.enum(["context", "untilReady", "manual"]);

export const thoughtPostscriptSchema = z.object({
  id: idSchema,
  text: z.string().min(1).max(2_000),
  createdAt: isoTimestampSchema,
});

export const thoughtSchema = z.object({
  id: idSchema,
  title: z.string().max(240).default(""),
  body: z.string().max(40_000).default(""),
  topics: z.array(z.string().min(1).max(60)).max(24).default([]),
  rereadMode: thoughtRereadModeSchema.optional(),
  pinned: z.boolean().default(false),
  readWhen: z.string().max(240).optional(),
  linkedEmotions: z.array(z.string().min(1).max(80)).max(24).optional(),
  linkedTriggers: z.array(z.string().min(1).max(140)).max(24).optional(),
  tinyStep: z.string().max(280).optional(),
  anchorQuote: z.string().max(320).optional(),
  postscripts: z.array(thoughtPostscriptSchema).max(100).optional(),
  helpfulCount: z.number().int().min(0).optional(),
  lastHelpfulAt: isoTimestampSchema.optional(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().default(null),
});

export type ThoughtRereadMode = z.infer<typeof thoughtRereadModeSchema>;
export type ThoughtPostscript = z.infer<typeof thoughtPostscriptSchema>;
export type Thought = z.infer<typeof thoughtSchema>;
