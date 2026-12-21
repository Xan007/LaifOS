import type { JournalEntry } from "../schemas/journal.ts";

export interface JournalSearchFilters {
  readonly emotion?: string;
  readonly templateId?: string;
  readonly toReread?: boolean;
  /** When true, picks a single entry from the filtered pool. */
  readonly random?: boolean;
  /** Optional deterministic RNG for tests. Defaults to `Math.random`. */
  readonly rng?: () => number;
}

/** Extension seam for future local/on-device semantic search embeddings. */
export interface SemanticSearchProvider {
  search(query: string, entries: readonly JournalEntry[]): Promise<JournalEntry[]>;
}

/** Lowercases text and strips combining diacritics (tildes/accents). */
export function normalizeSearchText(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Fast in-memory keyword and filter search over decrypted journal entries.
 * Accent- and case-insensitive across title, plain text body, and emotions.
 */
export function searchJournalEntries(
  entries: readonly JournalEntry[],
  query: string,
  filters: JournalSearchFilters = {},
): JournalEntry[] {
  const normalizedQuery = normalizeSearchText(query);
  const tokens = normalizedQuery.length > 0 ? normalizedQuery.split(/\s+/) : [];
  const targetEmotion = filters.emotion ? normalizeSearchText(filters.emotion) : null;

  const filtered = entries.filter((entry) => {
    if (entry.deletedAt) return false;
    if (filters.toReread !== undefined && entry.toReread !== filters.toReread) return false;
    if (filters.templateId && entry.templateId !== filters.templateId) return false;

    if (targetEmotion) {
      const hasEmotion = entry.emotions.some((e) => normalizeSearchText(e) === targetEmotion);
      if (!hasEmotion) return false;
    }

    if (tokens.length === 0) return true;

    const haystack = normalizeSearchText(
      `${entry.title} ${entry.aiSummary ?? entry.daySummary ?? ""} ${entry.content.plainText} ${entry.emotions.join(" ")}`,
    );
    return tokens.every((token) => haystack.includes(token));
  });

  if (filters.random && filtered.length > 0) {
    const rng = filters.rng ?? Math.random;
    const index = Math.min(filtered.length - 1, Math.floor(rng() * filtered.length));
    const picked = filtered[index];
    return picked ? [picked] : [];
  }

  return filtered;
}
