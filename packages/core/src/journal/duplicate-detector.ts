import type { JournalEntry } from "../schemas/journal.ts";
import { journalDate } from "./journal-date.ts";

export type DuplicateReason = "prefix" | "identical" | "conflict-copy";

export interface DuplicateJournalGroup {
  keeper: JournalEntry;
  duplicates: JournalEntry[];
  reason: DuplicateReason;
}

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const CONFLICT_SUFFIX = /\s*\(copia en conflicto\)\s*$/i;

function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

function baseTitle(title: string): string {
  return title.replace(CONFLICT_SUFFIX, "").trim().toLowerCase();
}

function isConflictCopy(entry: JournalEntry): boolean {
  return entry.id.startsWith("conflict-") || CONFLICT_SUFFIX.test(entry.title);
}

function pickKeeper(entries: readonly JournalEntry[]): JournalEntry {
  return entries.slice().sort((a, b) => {
    const lenDiff = normalizeText(b.content.plainText).length - normalizeText(a.content.plainText).length;
    if (lenDiff !== 0) return lenDiff;
    const conflictDiff = Number(isConflictCopy(a)) - Number(isConflictCopy(b));
    if (conflictDiff !== 0) return conflictDiff;
    const updatedDiff = Date.parse(b.updatedAt) - Date.parse(a.updatedAt);
    if (updatedDiff !== 0) return updatedDiff;
    return a.id.localeCompare(b.id);
  })[0]!;
}

/**
 * Detects likely duplicate or partial-fragment journal entries created within
 * a short time window on the same day, or left behind as `(copia en conflicto)`.
 * Never modifies or deletes any entries.
 */
export function detectDuplicateJournalGroups(
  entries: readonly JournalEntry[],
  options: { windowMs?: number } = {},
): DuplicateJournalGroup[] {
  const windowMs = options.windowMs ?? DEFAULT_WINDOW_MS;
  const active = entries.filter((entry) => !entry.deletedAt);
  const byDay = new Map<string, JournalEntry[]>();

  for (const entry of active) {
    const day = journalDate(entry.createdAt);
    const list = byDay.get(day) ?? [];
    list.push(entry);
    byDay.set(day, list);
  }

  const groups: DuplicateJournalGroup[] = [];
  const consumed = new Set<string>();

  for (const dayEntries of byDay.values()) {
    if (dayEntries.length < 2) continue;
    const sorted = dayEntries.slice().sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));

    for (let i = 0; i < sorted.length; i++) {
      const seed = sorted[i]!;
      if (consumed.has(seed.id)) continue;

      const seedTime = Date.parse(seed.createdAt);
      const seedBaseTitle = baseTitle(seed.title);
      const cluster: JournalEntry[] = [seed];

      for (let j = i + 1; j < sorted.length; j++) {
        const candidate = sorted[j]!;
        if (consumed.has(candidate.id)) continue;
        const withinWindow = Math.abs(Date.parse(candidate.createdAt) - seedTime) <= windowMs;
        const conflictPair =
          (isConflictCopy(seed) || isConflictCopy(candidate)) &&
          seedBaseTitle === baseTitle(candidate.title);
        if (withinWindow || conflictPair) {
          cluster.push(candidate);
        }
      }

      if (cluster.length < 2) continue;

      const keeper = pickKeeper(cluster);
      const keeperText = normalizeText(keeper.content.plainText);
      const duplicates: JournalEntry[] = [];
      let hasConflict = false;
      let hasPrefix = false;

      for (const candidate of cluster) {
        if (candidate.id === keeper.id) continue;
        const candidateText = normalizeText(candidate.content.plainText);
        const conflict = isConflictCopy(candidate);
        const identical = candidateText === keeperText && keeperText.length > 0;
        const emptyDup = candidateText.length === 0 && keeperText.length > 0;
        const prefix =
          candidateText.length > 0 &&
          keeperText.length > candidateText.length &&
          keeperText.startsWith(candidateText);

        if (identical || emptyDup || prefix || (conflict && (identical || prefix || candidateText.length === 0))) {
          duplicates.push(candidate);
          if (conflict) hasConflict = true;
          else if (prefix || emptyDup) hasPrefix = true;
        }
      }

      if (duplicates.length > 0) {
        consumed.add(keeper.id);
        for (const dup of duplicates) consumed.add(dup.id);
        groups.push({
          keeper,
          duplicates,
          reason: hasConflict ? "conflict-copy" : hasPrefix ? "prefix" : "identical",
        });
      }
    }
  }

  return groups;
}
