import { z } from "zod";
import type { JournalAiMode } from "./journal-assistant.ts";
import { cleanStringList, stripThinkBlocks, extractJsonObject, tryParseJsonRecord, extractArrayField, extractStringField, looksLikeJsonFragment } from "./journal-json.ts";

export interface JournalRelevantThought {
  readonly title: string;
  readonly anchorQuote?: string;
  readonly readWhen?: string;
  readonly tinyStep?: string;
}

export function formatRelevantThoughtsForAi(
  thoughts?: readonly JournalRelevantThought[],
): string {
  if (!thoughts || thoughts.length === 0) return "";
  const lines = thoughts
    .slice(0, 2)
    .map((item) => {
      const parts = [
        item.title.trim() || item.readWhen?.trim() || "Escrito propio",
        item.anchorQuote?.trim() ? `«${item.anchorQuote.trim().slice(0, 180)}»` : "",
        item.tinyStep?.trim() ? `Paso: ${item.tinyStep.trim().slice(0, 120)}` : "",
      ].filter(Boolean);
      return `- ${parts.join(" — ")}`;
    })
    .filter(Boolean);
  if (lines.length === 0) return "";
  return `Escritos propios del usuario relevantes para este momento (úsalos con respeto solo si encajan):\n${lines.join("\n")}`;
}

export const journalSuggestedEmotionSchema = z.object({
  label: z.string().trim().min(1).max(60),
  clue: z.string().trim().min(1).max(180).optional(),
  checkQuestion: z.string().trim().min(1).max(200).optional(),
  suggestedTriggerTags: z.array(z.string().trim().min(1).max(60)).max(2).optional(),
});

export type JournalSuggestedEmotion = z.infer<typeof journalSuggestedEmotionSchema>;

export const journalAiOutputSchema = z.object({
  reflection: z.string().trim().max(1800).optional(),
  questions: z.array(z.string().trim().min(1).max(240)).max(2).optional(),
  titles: z.array(z.string().trim().min(1).max(80)).max(3).optional(),
  emotions: z.array(z.string().trim().min(1).max(60)).max(5).optional(),
  emotionSuggestions: z.array(journalSuggestedEmotionSchema).max(5).optional(),
  memorySummary: z.string().trim().max(360).optional(),
});

export type JournalAiOutput = z.infer<typeof journalAiOutputSchema>;

function cleanInlineLabel(value: string, maxLen: number): string {
  return value
    .trim()
    .replace(/^[-•*\d.)\s]+/, "")
    .replace(/^["«»“”]|["«»“”]$/g, "")
    .trim()
    .slice(0, maxLen);
}

function normalizeEmotionHypotheses(
  value: unknown,
  existingEmotions: readonly string[],
): { labels: string[]; suggestions: JournalSuggestedEmotion[] } {
  if (!Array.isArray(value)) return { labels: [], suggestions: [] };

  const existingByKey = new Map(
    existingEmotions.map((label) => [label.trim().toLowerCase(), label.trim()]),
  );
  const seen = new Set<string>();
  const matched: JournalSuggestedEmotion[] = [];
  const novel: JournalSuggestedEmotion[] = [];

  for (const item of value) {
    let rawLabel = "";
    let rawClue = "";
    let rawCheckQuestion = "";
    let rawTriggerTags: unknown;

    if (typeof item === "string") {
      rawLabel = item;
    } else if (item && typeof item === "object" && !Array.isArray(item)) {
      const record = item as Record<string, unknown>;
      if (typeof record.label === "string") rawLabel = record.label;
      else if (typeof record.emotion === "string") rawLabel = record.emotion;
      if (typeof record.clue === "string") rawClue = record.clue;
      if (typeof record.checkQuestion === "string") rawCheckQuestion = record.checkQuestion;
      rawTriggerTags = record.suggestedTriggerTags ?? record.triggerTags;
    }

    const cleaned = cleanInlineLabel(rawLabel, 60);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    const canonical = existingByKey.get(key);
    const clue = rawClue.trim().slice(0, 180) || undefined;
    const checkQuestion = rawCheckQuestion.trim().slice(0, 200) || undefined;
    const suggestedTriggerTags = cleanStringList(rawTriggerTags, 2, 60);
    const validated = journalSuggestedEmotionSchema.safeParse({
      label: canonical ?? cleaned,
      ...(clue ? { clue } : {}),
      ...(checkQuestion ? { checkQuestion } : {}),
      ...(suggestedTriggerTags.length > 0 ? { suggestedTriggerTags } : {}),
    });
    if (!validated.success) continue;

    if (canonical) {
      matched.push(validated.data);
    } else {
      novel.push(validated.data);
    }
  }

  const suggestions = [...matched, ...novel].slice(0, 5);
  return {
    labels: suggestions.map((item) => item.label),
    suggestions,
  };
}

function normalizeParsedRecord(
  record: Record<string, unknown>,
  mode: JournalAiMode,
  existingEmotions: readonly string[],
): {
  reflection: string;
  questions: string[];
  titles: string[];
  emotions: string[];
  emotionSuggestions: JournalSuggestedEmotion[];
  memorySummary: string;
} {
  const wantsOpinion = mode === "opinion" || mode === "both";
  const wantsOrganize = mode === "organize" || mode === "both";

  const rawReflection =
    typeof record.reflection === "string"
      ? record.reflection
      : typeof record.summary === "string"
        ? record.summary
        : "";
  const rawMemory =
    typeof record.memorySummary === "string"
      ? record.memorySummary
      : typeof record.daySummary === "string"
        ? record.daySummary
        : "";

  const emotionData = wantsOrganize
    ? normalizeEmotionHypotheses(record.emotions ?? record.emotionSuggestions, existingEmotions)
    : { labels: [], suggestions: [] };

  const candidate = {
    reflection: wantsOpinion ? rawReflection.trim().slice(0, 1800) : undefined,
    questions: wantsOpinion ? cleanStringList(record.questions, 2, 240) : undefined,
    titles: wantsOrganize ? cleanStringList(record.titles, 3, 80) : undefined,
    emotions: wantsOrganize ? emotionData.labels : undefined,
    emotionSuggestions: wantsOrganize ? emotionData.suggestions : undefined,
    memorySummary: rawMemory.trim().slice(0, 360) || undefined,
  };

  const validated = journalAiOutputSchema.safeParse(candidate);
  if (validated.success) {
    return {
      reflection: validated.data.reflection ?? "",
      questions: validated.data.questions ?? [],
      titles: validated.data.titles ?? [],
      emotions: validated.data.emotions ?? [],
      emotionSuggestions: validated.data.emotionSuggestions ?? [],
      memorySummary: validated.data.memorySummary ?? "",
    };
  }

  return {
    reflection: candidate.reflection ?? "",
    questions: candidate.questions ?? [],
    titles: candidate.titles ?? [],
    emotions: candidate.emotions ?? [],
    emotionSuggestions: candidate.emotionSuggestions ?? [],
    memorySummary: candidate.memorySummary ?? "",
  };
}

/**
 * Parses and validates raw LLM text into structured journal analysis output.
 * Degrades cleanly to partial field recovery or plain reflection text when a fallback
 * model ignores JSON formatting, never leaking raw JSON syntax.
 */
export function parseJournalAnalysisResponse(
  raw: string,
  mode: JournalAiMode,
  existingEmotions: readonly string[] = [],
): {
  reflection: string;
  questions: string[];
  titles: string[];
  emotions: string[];
  emotionSuggestions: JournalSuggestedEmotion[];
  memorySummary: string;
  degraded: boolean;
} {
  const cleanedRaw = stripThinkBlocks(raw);
  const jsonCandidate = extractJsonObject(cleanedRaw);

  if (jsonCandidate) {
    const record = tryParseJsonRecord(jsonCandidate);
    if (record) {
      return {
        ...normalizeParsedRecord(record, mode, existingEmotions),
        degraded: false,
      };
    }
  }

  // Attempt targeted regex recovery for malformed or truncated JSON (even without a closing brace).
  const recoverySource = jsonCandidate ?? (looksLikeJsonFragment(cleanedRaw) ? cleanedRaw : null);
  if (recoverySource) {
    const recoveredRecord: Record<string, unknown> = {
      reflection:
        extractStringField(recoverySource, "reflection") ||
        extractStringField(recoverySource, "summary"),
      questions: extractArrayField(recoverySource, "questions"),
      titles: extractArrayField(recoverySource, "titles"),
      emotions: extractArrayField(recoverySource, "emotions"),
      memorySummary:
        extractStringField(recoverySource, "memorySummary") ||
        extractStringField(recoverySource, "daySummary"),
    };
    const normalized = normalizeParsedRecord(recoveredRecord, mode, existingEmotions);
    if (
      normalized.reflection ||
      normalized.questions.length ||
      normalized.titles.length ||
      normalized.emotions.length ||
      normalized.memorySummary
    ) {
      return { ...normalized, degraded: true };
    }
  }

  // Graceful prose degradation when the model answered in natural Spanish without JSON.
  const wantsOpinion = mode === "opinion" || mode === "both";
  if (wantsOpinion && cleanedRaw && !looksLikeJsonFragment(cleanedRaw)) {
    const prose = cleanedRaw
      .replace(/^```[\w-]*\s*|\s*```$/g, "")
      .trim()
      .slice(0, 1800);
    if (prose) {
      return {
        reflection: prose,
        questions: [],
        titles: [],
        emotions: [],
        emotionSuggestions: [],
        memorySummary: "",
        degraded: true,
      };
    }
  }

  return {
    reflection: "",
    questions: [],
    titles: [],
    emotions: [],
    emotionSuggestions: [],
    memorySummary: "",
    degraded: true,
  };
}
