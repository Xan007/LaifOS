import { z } from "zod";
import { idSchema, isoTimestampSchema, mediaRefSchema } from "./common.ts";

export const journalAiOpinionSchema = z.object({
  summary: z.string(),
  questions: z.array(z.string()),
  includedLimits: z.boolean(),
  generatedAt: isoTimestampSchema,
});

export const journalAiReflectionSchema = z.object({
  text: z.string().min(1),
  questions: z.array(z.string()).max(3).optional(),
  createdAt: isoTimestampSchema,
});

const excerpt = z.string().trim().min(4).max(180).optional();
export const emotionEvidenceSchema = z.object({
  triggerTags: excerpt, emotion: excerpt, signals: excerpt, thought: excerpt,
  action: excerpt, impact: excerpt, worse: excerpt, helpedBy: excerpt,
});
export type EmotionEvidence = z.infer<typeof emotionEvidenceSchema>;

export const emotionCheckInSchema = z.object({
  emotion: z.string().min(1).max(80),
  signals: z.array(z.string().min(1).max(120)).max(8),
  note: z.string().max(280).optional(),
  triggerTags: z.array(z.string().min(1).max(60)).max(8).optional(),
  triggerNote: z.string().max(280).optional(),
  helpedBy: z.array(z.string().min(1).max(60)).max(8).optional(),
  helpedNote: z.string().max(280).optional(),
  inferred: z.literal(true).optional(),
  evidence: emotionEvidenceSchema.optional(),
  confirmedAt: isoTimestampSchema,
});

export const journalContentSchema = z.object({
  /** Tiptap/ProseMirror JSON document. */
  doc: z.record(z.string(), z.unknown()),
  /** Derived plain text for fast local search and grid previews. */
  plainText: z.string(),
});

export const mapAnalysisSchema = z.object({
  brightSpot: z.string().optional(),
  question: z.string().optional(),
  narrativeSummary: z.string().optional(),
  trigger: z.string().optional(),
  reaction: z.string().optional(),
  whatHelped: z.string().optional(),
  keyQuote: z.string().max(140).optional(),
  emotions: z.array(z.string()).optional(),
});
export type MapAnalysis = z.infer<typeof mapAnalysisSchema>;

export const journalEntrySchema = z.object({
  id: idSchema,
  title: z.string(),
  content: journalContentSchema,
  cover: mediaRefSchema.optional(),
  sticker: mediaRefSchema.optional(),
  /** Simple emotion labels/ids — no numeric intensity sliders by design. */
  emotions: z.array(z.string().min(1).max(80)),
  /** Optional conscious check-ins explaining why each emotion was confirmed (signals/note). */
  analysis: mapAnalysisSchema.optional(),
  analysisHash: z.string().optional(),
  emotionCheckIns: z.array(emotionCheckInSchema).max(30).optional(),
  templateId: idSchema.optional(),
  toReread: z.boolean(),
  /** Short internal summary (1-2 natural lines) used by search and quick chat context. */
  aiSummary: z.string().max(500).optional(),
  /** Latest reflection saved by the user at the foot of the entry (collapsible & removable). */
  aiReflection: journalAiReflectionSchema.optional(),
  /** @deprecated Legacy summary field kept for backward compatibility. */
  daySummary: z.string().max(500).optional(),
  /** @deprecated Legacy opinion field kept for backward compatibility. */
  aiOpinion: journalAiOpinionSchema.optional(),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});

export const journalTemplateSchema = z.object({
  id: idSchema,
  name: z.string().min(1).max(120),
  prompts: z.array(z.string().min(1).max(400)),
  createdAt: isoTimestampSchema,
  updatedAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});

export const emotionCatalogItemSchema = z.object({
  id: idSchema,
  label: z.string().min(1).max(60),
  createdAt: isoTimestampSchema,
  deletedAt: isoTimestampSchema.nullable().optional(),
});

export type JournalAiOpinion = z.infer<typeof journalAiOpinionSchema>;
export type JournalAiReflection = z.infer<typeof journalAiReflectionSchema>;
export type EmotionCheckIn = z.infer<typeof emotionCheckInSchema>;
export type JournalContent = z.infer<typeof journalContentSchema>;
export type JournalEntry = z.infer<typeof journalEntrySchema>;
export type JournalTemplate = z.infer<typeof journalTemplateSchema>;
export type EmotionCatalogItem = z.infer<typeof emotionCatalogItemSchema>;
