import { canonicalizeEmotionLabel } from "../diario/emotionCanonical.ts";
import type { EmotionCheckIn, JournalEntry } from "../schemas/journal.ts";
import {
  findEmotionGuide,
  getEmotionMotionProfile,
  getEmotionVisualKind,
  isUnsureEmotion,
  type EmotionVisualKind,
} from "./emotion-guide.ts";

import type { AnalyticsEntryLike, EmotionValence } from "./emotion-report.ts";

export function normalizeKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

export function classifyEmotionValence(emotionLabel: string): EmotionValence {
  if (isUnsureEmotion(emotionLabel)) return "neutral";
  const kind = getEmotionVisualKind(canonicalizeEmotionLabel(emotionLabel));
  if (kind === "open") return "grounding";
  if (kind === "steady") return "neutral";
  return "draining";
}

export function canonicalEmotion(label: string): {
  id: string;
  label: string;
  visualKind: EmotionVisualKind;
  hue: number;
  valence: EmotionValence;
} {
  label = canonicalizeEmotionLabel(label);
  if (isUnsureEmotion(label)) {
    return {
      id: "unsure",
      label: "Aún no lo sé",
      visualKind: "steady",
      hue: 250,
      valence: "neutral",
    };
  }
  const guide = findEmotionGuide(label);
  const profile = getEmotionMotionProfile(label);
  const visualKind = getEmotionVisualKind(label);
  return {
    id: guide?.id ?? normalizeKey(label),
    label: guide?.label ?? (normalizeKey(label) === 'satisfaccion' ? 'Satisfacción'
      : label.trim().charAt(0).toLocaleUpperCase('es') + label.trim().slice(1).toLocaleLowerCase('es')),
    visualKind,
    hue: profile.hue,
    valence: classifyEmotionValence(label),
  };
}

export function collectEntryCheckIns(entry: AnalyticsEntryLike): EmotionCheckIn[] {
  const unique = new Map<string, EmotionCheckIn>();
  for (const item of entry.emotionCheckIns ?? []) {
    const key = canonicalEmotion(item.emotion).id;
    const previous = unique.get(key);
    const merge = (a?: string[], b?: string[]) => [...new Set([...(a ?? []), ...(b ?? [])])];
    unique.set(key, previous ? {
      ...item, ...previous, signals: merge(previous.signals, item.signals),
      triggerTags: merge(previous.triggerTags, item.triggerTags),
      helpedBy: merge(previous.helpedBy, item.helpedBy),
    } : item);
  }
  const existing = [...unique.values()];
  const covered = new Set(existing.map((c) => canonicalEmotion(c.emotion).id));
  const synthesized: EmotionCheckIn[] = [];

  // Keep legacy entries (with `emotions[]` only) visible inside the tapestry & counts.
  for (const label of entry.emotions) {
    const canon = canonicalEmotion(label);
    if (covered.has(canon.id)) continue;
    covered.add(canon.id);
    synthesized.push({
      emotion: canon.label,
      signals: [],
      confirmedAt: entry.createdAt,
    });
  }

  return [...existing, ...synthesized];
}

/**
 * Retrieves up to 2–3 prior `helpedBy` items or notes for the same emotion,
 * enabling the calm 1-line "Otra vez te ayudó: ..." whisper in `EmotionVerifyPanel`.
 */
export function getHelpedByHistory(
  entries: readonly Pick<JournalEntry, "id" | "createdAt" | "emotionCheckIns">[],
  emotionLabel: string,
  options: { readonly excludeEntryId?: string; readonly limit?: number } = {},
): string[] {
  const targetId = canonicalEmotion(emotionLabel).id;
  const limit = options.limit ?? 3;
  const seen = new Set<string>();
  const items: string[] = [];

  const ordered = [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  for (const entry of ordered) {
    if (options.excludeEntryId && entry.id === options.excludeEntryId) continue;
    for (const checkIn of entry.emotionCheckIns ?? []) {
      if (canonicalEmotion(checkIn.emotion).id !== targetId) continue;
      for (const candidate of [...(checkIn.helpedBy ?? []), ...(checkIn.helpedNote ? [checkIn.helpedNote] : [])]) {
        const cleaned = candidate.trim();
        const key = normalizeKey(cleaned);
        if (!key || seen.has(key)) continue;
        seen.add(key);
        items.push(cleaned);
        if (items.length >= limit) return items;
      }
    }
  }
  return items;
}
