import { isUnsureEmotion } from "./emotion-guide.ts";
import { normalizeKey } from "./emotion-history.ts";
import type { DayTapestryItem } from "./emotion-report.ts";

type TaggedDays = Map<string, { label: string; dates: Set<string> }>;
type Source = { id: string; title: string; date: string; helpedBy: readonly string[] };

function record(tags: TaggedDays, label: string, date: string) {
  const key = normalizeKey(label);
  const item = tags.get(key) ?? { label, dates: new Set<string>() };
  item.dates.add(date);
  tags.set(key, item);
}

function repeated(tags: TaggedDays) {
  const [first] = [...tags.values()].sort((a, b) => b.dates.size - a.dates.size);
  return first && first.dates.size >= 2 ? { label: first.label, days: first.dates.size } : undefined;
}

// Join within a single check-in, never across emotions, entries or days.
export function emotionCoincidences(days: readonly DayTapestryItem[]) {
  const pairs = new Map<string, {
    emotion: string;
    trigger: string;
    dates: Set<string>;
    signals: TaggedDays;
    help: TaggedDays;
    sources: Map<string, Source>;
  }>();
  const observed = new Map<string, Set<string>>();
  for (const { date, emotions } of days) {
    for (const chip of emotions) {
      if (isUnsureEmotion(chip.label)) continue;
      const emotion = normalizeKey(chip.label);
      const triggers = chip.triggerTags.filter((value) =>
        !["otros", "sin motivo claro"].includes(normalizeKey(value)));
      if (!triggers.length) continue;
      const dates = observed.get(emotion) ?? new Set<string>();
      dates.add(date);
      observed.set(emotion, dates);
      for (const trigger of triggers) {
        const key = JSON.stringify([emotion, normalizeKey(trigger)]);
        const pair = pairs.get(key) ?? {
          emotion: chip.label, trigger, dates: new Set<string>(),
          signals: new Map<string, { label: string; dates: Set<string> }>(),
          help: new Map<string, { label: string; dates: Set<string> }>(), sources: new Map<string, Source>(),
        };
        pair.dates.add(date);
        for (const signal of chip.signals) record(pair.signals, signal, date);
        for (const help of chip.helpedBy) record(pair.help, help, date);
        pair.sources.set(chip.entryId, { id: chip.entryId, title: chip.entryTitle, date, helpedBy: chip.helpedBy });
        pairs.set(key, pair);
      }
    }
  }

  return [...pairs.values()]
    .filter((pair) => pair.dates.size >= 2)
    .map((pair) => ({
      emotion: pair.emotion, trigger: pair.trigger, days: pair.dates.size,
      observedDays: observed.get(normalizeKey(pair.emotion))!.size,
      signal: repeated(pair.signals), help: repeated(pair.help),
      sources: [...pair.sources.values()].sort((a: Source, b: Source) => b.date.localeCompare(a.date)),
    }))
    .sort((a, b) => b.days - a.days || Number(Boolean(b.help)) - Number(Boolean(a.help)));
}

export type EmotionCoincidence = ReturnType<typeof emotionCoincidences>[number];

export function summarizeCoincidence(pair: EmotionCoincidence) {
  return [
    '«' + pair.emotion + '» y «' + pair.trigger + '» coincidieron en ' + pair.days + ' días.',
    pair.signal && 'En ' + pair.signal.days + ' de esos días notaste «' + pair.signal.label + '».',
    pair.help && 'En ' + pair.help.days + ' de esos días anotaste que te ayudó «' + pair.help.label + '».',
  ].filter(Boolean).join(" ");
}
