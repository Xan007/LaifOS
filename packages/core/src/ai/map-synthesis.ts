import { canonicalEmotion, normalizeKey } from "../journal/emotion-history.ts";
import { type MapAnalysis } from "../schemas/journal.ts";

function words(text: string) {
  return normalizeKey(text).match(/[\p{L}\p{N}]+/gu) ?? [];
}

function overlaps(a: string, b: string) {
  const left = words(a), right = words(b);
  const pool = [...right];
  let shared = 0;
  for (const word of left) {
    const index = pool.indexOf(word);
    if (index >= 0) { pool.splice(index, 1); shared++; }
  }
  return shared >= 0.7 * Math.min(left.length, right.length);
}

export function normalizeAndDeduplicateAnalysis(data: Record<string, unknown>, body: string) {
  const result: MapAnalysis = {};
  const used: string[] = [];
  function take(raw: unknown, limit: number) {
    if (typeof raw !== "string") return;
    const value = raw.trim();
    if (!value || value.length > 600 || value.split(/\s+/).length > limit || !words(value).length ||
        used.some(previous => overlaps(previous, value))) return;
    used.push(value);
    return value;
  }
  {
    const quote = data.keyQuote;
    if (typeof quote === "string" && quote.trim().length >= 4 && quote.length <= 140 && body.includes(quote)) {
      result.keyQuote = take(quote, 140);
    }
    if (typeof data.narrativeSummary === "string") {
      const sentences: string[] = [];
      let remaining = 60;
      for (const part of data.narrativeSummary.split(/(?<=[.!?])\s+/)) {
        const sentence = take(part, remaining);
        if (sentence) { sentences.push(sentence); remaining -= sentence.split(/\s+/).length; }
        if (sentences.length === 3) break;
      }
      if (sentences.length) result.narrativeSummary = sentences.join(" ");
    }
    const labels = new Map<string, string>();
    if (Array.isArray(data.emotions)) for (const item of data.emotions) {
      const raw: unknown = typeof item === "string" ? item : item?.label;
      if (typeof raw !== "string" || !raw.trim()) continue;
      const { label } = canonicalEmotion(raw.trim());
      labels.set(normalizeKey(label), label.charAt(0).toUpperCase() + label.slice(1));
    }
    if (labels.size) result.emotions = [...labels.values()];
  }
  for (const field of ["trigger", "reaction", "whatHelped"] as const) {
    const text = take(data[field], field === "reaction" ? 14 : 12);
    if (text) result[field] = text;
  }
  return result;
}
