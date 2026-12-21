import type { EmotionVisualKind } from "./emotion-guide.ts";
import { normalizeKey, canonicalEmotion, collectEntryCheckIns } from "./emotion-history.ts";
export { classifyEmotionValence, getHelpedByHistory } from "./emotion-history.ts";
import { journalDate } from "./journal-date.ts";
import type {
  AnalyticsEntryLike, DayTapestryItem, EmotionAnalyticsReport, EmotionProfileItem,
  EmotionRange, EmotionTapestryChip, EmotionValence, FrequentSignalItem,
  RankedLabelCount, TriggerImpactItem,
} from "./emotion-report.ts";
export * from "./emotion-report.ts";

export function getRangeCutoff(range: EmotionRange, now = new Date()): number | null {
  if (range === "all") return null;
  const days = range === "14d" ? 14 : range === "30d" ? 30 : 90;
  const cutoff = new Date(now.getTime());
  cutoff.setDate(cutoff.getDate() - (days - 1));
  cutoff.setHours(0, 0, 0, 0);
  return cutoff.getTime();
}

function rankCounts(map: Map<string, { label: string; count: number }>): RankedLabelCount[] {
  return [...map.values()].sort(
    (a, b) => b.count - a.count || a.label.localeCompare(b.label, "es"),
  );
}

function addCount(map: Map<string, { label: string; count: number }>, rawLabel: string) {
  const cleaned = rawLabel.trim();
  const key = normalizeKey(cleaned);
  if (!key) return;
  const prev = map.get(key);
  if (prev) prev.count += 1;
  else map.set(key, { label: cleaned, count: 1 });
}

/**
 * Pure, local E2EE-safe analytics over decrypted journal entries.
 * Never sends data anywhere and never invents clinical scores or percentages.
 */
export function buildEmotionAnalytics(
  entries: readonly AnalyticsEntryLike[],
  range: EmotionRange = "30d",
  options: { readonly now?: Date } = {},
): EmotionAnalyticsReport {
  const now = options.now ?? new Date();
  const cutoff = getRangeCutoff(range, now);

  const inRange = entries
    .filter((entry) => !entry.deletedAt)
    .filter((entry) => cutoff === null || Date.parse(entry.createdAt) >= cutoff)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const dayMap = new Map<string, EmotionTapestryChip[]>();
  const triggerAcc = new Map<
    string,
    {
      trigger: string;
      count: number;
      drainingCount: number;
      groundingCount: number;
      emotions: Map<string, { label: string; count: number; hue: number; visualKind: EmotionVisualKind }>;
      signals: Map<string, { label: string; count: number }>;
      helpedBy: Map<string, { label: string; count: number }>;
      helpedNotes: string[];
      entries: Map<string, { id: string; title: string; date: string }>;
    }
  >();
  const emotionAcc = new Map<
    string,
    {
      id: string;
      label: string;
      count: number;
      valence: EmotionValence;
      visualKind: EmotionVisualKind;
      hue: number;
      signals: Map<string, { label: string; count: number }>;
      triggers: Map<string, { label: string; count: number }>;
      helpedBy: Map<string, { label: string; count: number }>;
      helpedNotes: string[];
      recentNotes: string[];
      entryIds: Set<string>;
    }
  >();
  const signalAcc = new Map<
    string,
    {
      signal: string;
      count: number;
      emotions: Map<string, { label: string; count: number }>;
    }
  >();

  let totalCheckIns = 0;
  let unsureCount = 0;

  for (const entry of inRange) {
    const date = journalDate(entry.createdAt);
    const title = entry.title.trim() || "Sin título";
    const checkIns = collectEntryCheckIns(entry);
    if (checkIns.length === 0) continue;

    for (const checkIn of checkIns) {
      totalCheckIns += 1;
      const canon = canonicalEmotion(checkIn.emotion);
      if (canon.id === "unsure") unsureCount += 1;

      const tags = (checkIn.triggerTags ?? []).map((t) => t.trim()).filter(Boolean);
      const triggerNote = checkIn.triggerNote?.trim();
      const helpedTags = (checkIn.helpedBy ?? []).map((h) => h.trim()).filter(Boolean);
      const helpedNote = checkIn.helpedNote?.trim();
      const signals = checkIn.signals.map((s) => s.trim()).filter(Boolean);
      const note = checkIn.note?.trim();

      // 1. Tapestry day
      const dayChips = dayMap.get(date) ?? [];
      dayChips.push({
        label: canon.label,
        visualKind: canon.visualKind,
        hue: canon.hue,
        valence: canon.valence,
        entryId: entry.id,
        entryTitle: title,
        triggerTags: tags,
        signals,
        helpedBy: helpedTags,
        ...(triggerNote ? { triggerNote } : {}),
        ...(note ? { note } : {}),
        ...(helpedNote ? { helpedNote } : {}),
      });
      dayMap.set(date, dayChips);

      // 2. Emotion profile
      let eBucket = emotionAcc.get(canon.id);
      if (!eBucket) {
        eBucket = {
          id: canon.id,
          label: canon.label,
          count: 0,
          valence: canon.valence,
          visualKind: canon.visualKind,
          hue: canon.hue,
          signals: new Map(),
          triggers: new Map(),
          helpedBy: new Map(),
          helpedNotes: [],
          recentNotes: [],
          entryIds: new Set(),
        };
        emotionAcc.set(canon.id, eBucket);
      }
      eBucket.count += 1;
      eBucket.entryIds.add(entry.id);
      for (const s of signals) addCount(eBucket.signals, s);
      const effectiveTriggers = tags.length > 0 ? tags : triggerNote ? ["Otros"] : [];
      for (const t of effectiveTriggers) addCount(eBucket.triggers, t);
      for (const h of helpedTags) addCount(eBucket.helpedBy, h);
      if (helpedNote && !eBucket.helpedNotes.includes(helpedNote)) {
        eBucket.helpedNotes.unshift(helpedNote);
      }
      if (note && !eBucket.recentNotes.includes(note)) {
        eBucket.recentNotes.unshift(note);
      }

      // 3. Signals accumulator
      for (const s of signals) {
        const sKey = normalizeKey(s);
        let sBucket = signalAcc.get(sKey);
        if (!sBucket) {
          sBucket = { signal: s, count: 0, emotions: new Map() };
          signalAcc.set(sKey, sBucket);
        }
        sBucket.count += 1;
        addCount(sBucket.emotions, canon.label);
      }

      // 4. Trigger impact accumulator
      for (const triggerLabel of effectiveTriggers) {
        const tKey = normalizeKey(triggerLabel);
        let tBucket = triggerAcc.get(tKey);
        if (!tBucket) {
          tBucket = {
            trigger: triggerLabel,
            count: 0,
            drainingCount: 0,
            groundingCount: 0,
            emotions: new Map(),
            signals: new Map(),
            helpedBy: new Map(),
            helpedNotes: [],
            entries: new Map(),
          };
          triggerAcc.set(tKey, tBucket);
        }
        tBucket.count += 1;
        if (canon.valence === "draining") tBucket.drainingCount += 1;
        else if (canon.valence === "grounding") tBucket.groundingCount += 1;

        const prevEmo = tBucket.emotions.get(canon.id);
        if (prevEmo) prevEmo.count += 1;
        else {
          tBucket.emotions.set(canon.id, {
            label: canon.label,
            count: 1,
            hue: canon.hue,
            visualKind: canon.visualKind,
          });
        }
        for (const s of signals) addCount(tBucket.signals, s);
        for (const h of helpedTags) addCount(tBucket.helpedBy, h);
        if (helpedNote && !tBucket.helpedNotes.includes(helpedNote)) {
          tBucket.helpedNotes.unshift(helpedNote);
        }
        tBucket.entries.set(entry.id, { id: entry.id, title, date });
      }
    }
  }

  const dayTapestry: DayTapestryItem[] = [...dayMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, emotions]) => ({ date, emotions }));

  const triggerImpact: TriggerImpactItem[] = [...triggerAcc.values()]
    .map((bucket) => {
      const valence: EmotionValence =
        bucket.drainingCount > bucket.groundingCount
          ? "draining"
          : bucket.groundingCount > bucket.drainingCount
            ? "grounding"
            : "neutral";
      return {
        trigger: bucket.trigger,
        count: bucket.count,
        dayCount: new Set([...bucket.entries.values()].map((entry) => entry.date)).size,
        valence,
        drainingCount: bucket.drainingCount,
        groundingCount: bucket.groundingCount,
        emotions: [...bucket.emotions.values()].sort((a, b) => b.count - a.count),
        topSignals: rankCounts(bucket.signals).slice(0, 4),
        helpedBy: rankCounts(bucket.helpedBy).slice(0, 4),
        helpedNotes: bucket.helpedNotes.slice(0, 3),
        entries: [...bucket.entries.values()].sort((a, b) => b.date.localeCompare(a.date)),
      };
    })
    .sort((a, b) => b.count - a.count || a.trigger.localeCompare(b.trigger, "es"));

  const drainingTriggers = triggerImpact
    .filter((item) => item.valence === "draining")
    .sort((a, b) => b.drainingCount - a.drainingCount || b.count - a.count);

  const groundingTriggers = triggerImpact
    .filter((item) => item.valence === "grounding")
    .sort((a, b) => b.groundingCount - a.groundingCount || b.count - a.count);

  const emotionProfiles: EmotionProfileItem[] = [...emotionAcc.values()]
    .map((bucket) => ({
      id: bucket.id,
      label: bucket.label,
      count: bucket.count,
      valence: bucket.valence,
      visualKind: bucket.visualKind,
      hue: bucket.hue,
      topSignals: rankCounts(bucket.signals).slice(0, 5),
      topTriggers: rankCounts(bucket.triggers).slice(0, 5),
      helpedBy: rankCounts(bucket.helpedBy).slice(0, 5),
      helpedNotes: bucket.helpedNotes.slice(0, 3),
      recentNotes: bucket.recentNotes.slice(0, 3),
      entryIds: [...bucket.entryIds],
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "es"));

  const frequentSignals: FrequentSignalItem[] = [...signalAcc.values()]
    .map((bucket) => ({
      signal: bucket.signal,
      count: bucket.count,
      emotions: rankCounts(bucket.emotions).slice(0, 3),
    }))
    .sort((a, b) => b.count - a.count || a.signal.localeCompare(b.signal, "es"))
    .slice(0, 8);

  return {
    range,
    totalCheckIns,
    daysWithCheckIns: dayTapestry.length,
    dayTapestry,
    drainingTriggers,
    groundingTriggers,
    triggerImpact,
    emotionProfiles,
    frequentSignals,
    unsureCount,
  };
}
