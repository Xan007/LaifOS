import { z } from "zod";
import { idSchema, isoTimestampSchema } from "./common.ts";

export const chatCitedRefSchema = z.object({
  kind: z.string().min(1).max(60),
  id: idSchema,
  label: z.string().min(1).max(200),
});

export const chatThreadSchema = z.object({
  id: idSchema,
  title: z.string().min(1).max(160),
  sourceEntryId: idSchema.optional(),
  journalContext: z.string().optional(),
  reading: z.string().optional(),
  questions: z.array(z.string()).optional(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});

export const chatMessageSchema = z.object({
  id: idSchema,
  threadId: idSchema,
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  actions:z.array(z.string().max(300)).max(32).optional(),
  citedRefs: z.array(chatCitedRefSchema).optional(),
  createdAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});

export type ChatCitedRef = z.infer<typeof chatCitedRefSchema>;
export type ChatThread = z.infer<typeof chatThreadSchema>;
export type ChatMessage = z.infer<typeof chatMessageSchema>;
