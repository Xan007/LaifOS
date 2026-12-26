import { findEmotionGuide, type EmotionAnalyticsReport, evidenceFields, verifiedExcerpts, type EmotionEvidence } from '@laifos/core';
import type { Candidate } from './batchAnalysis';
import { findEmotionCheckIn } from '../emotions/emotionCheckIn';

export const headings: Record<keyof EmotionEvidence, string> = {
  triggerTags: 'Qué pasó antes', emotion: 'Cómo me sentí', signals: 'Qué noté en mí',
  thought: 'Qué pensé', action: 'Cómo reaccioné', impact: 'Cómo me afectó',
  worse: 'Qué lo intensificó', helpedBy: 'Qué me ayudó',
};

export function journalEpisodes(entries: Candidate[]) {
  return entries.flatMap((entry) => entry.labels.flatMap((label) => {
    const check = findEmotionCheckIn(entry.checks, label);
    if (!check) return [];
    const evidence = verifiedExcerpts(entry.body, check.evidence);
    const tags = {
      triggerTags: check.triggerTags?.filter((tag) => !['Otros', 'Sin motivo claro'].includes(tag)).join(', '),
      signals: check.signals.join(', '), helpedBy: check.helpedBy?.join(', '),
    };
    if (!evidenceFields.some((field) => field !== 'emotion' && evidence[field]) &&
        !Object.values(tags).some(Boolean)) return [];
    return [{ id: entry.id, title: entry.title, date: entry.date, label: findEmotionGuide(label)?.label ?? label, evidence, tags, inferred: !!check.inferred }];
  }));
}

export type Episode = ReturnType<typeof journalEpisodes>[number];

export function episodePayload(entries: Candidate[]) {
  const days = [...new Set(entries.map((entry) => entry.date))].sort();
  return entries.map(({ labels, date, body }, index) => ({
    ref: index + 1, day: days.indexOf(date) + 1, emotions: labels, text: body,
  }));
}

export function filterMoments(report: EmotionAnalyticsReport, selected: string[], together: boolean) {
  const byEntry = new Map<string, { date: string; id: string; title: string;
    chips: EmotionAnalyticsReport['dayTapestry'][number]['emotions'][number][] }>();
  for (const day of report.dayTapestry) {
    for (const chip of day.emotions) {
      const row = byEntry.get(chip.entryId) ?? { date: day.date, id: chip.entryId, title: chip.entryTitle, chips: [] };
      row.chips.push(chip);
      byEntry.set(row.id, row);
    }
  }
  return Array.from(byEntry.values()).reverse().flatMap((row) => {
    const labels = [...new Set(row.chips.map((chip) => chip.label))];
    const matches = row.chips.filter((chip) => !selected.length || selected.includes(chip.label));
    if (!matches.length || (together && !selected.every((label) => labels.includes(label)))) return [];
    return [{ ...row, labels, matches }];
  }).sort((a, b) => b.date.localeCompare(a.date));
}

export type Moment = ReturnType<typeof filterMoments>[number];

function normalized(s: string) {
  return (findEmotionGuide(s)?.label ?? s).trim().toLowerCase().normalize('NFD').replace(/\p{Mark}/gu,'');
}

export function focusEntries(entries: Candidate[], moments: Moment[], selected: string[]) {
  if (!selected.length) return entries;
  const ids = new Set(moments.map((row) => row.id));
  return entries.filter((entry) => ids.has(entry.id)).map((entry) => ({
    ...entry, labels: entry.labels.filter((label) => selected.some(item => normalized(item) === normalized(label))),
  })).filter((entry) => entry.labels.length);
}

export function momentStats(moments: Moment[], selected: string[]) {
  const groups = [
    ['En la misma entrada', (row: Moment) => row.labels.filter((label) => !selected.includes(label))],
    ['Qué pasó antes', (row: Moment) => row.matches.flatMap((chip) => chip.triggerTags.filter((t) => !['Otros', 'Sin motivo claro'].includes(t)))],
    ['Qué noté', (row: Moment) => row.matches.flatMap((chip) => chip.signals)],
    ['Qué me ayudó', (row: Moment) => row.matches.flatMap((chip) => chip.helpedBy)],
  ] as const;
  return groups.flatMap(([title, values], i) => {
    if (i === 0 && !selected.length) return [];
    const dates = new Map<string, Set<string>>();
    for (const row of moments) {
      for (const value of values(row)) {
        const key = [...dates.keys()].find(item => normalized(item) === normalized(value)) ?? value;
        const days = dates.get(key) ?? new Set<string>();
        days.add(row.date);
        dates.set(key, days);
      }
    }
    const items = [...dates].map(([label, days]) => ({ label, days: days.size })).sort((a,b) => b.days - a.days);
    return items.length ? [{ title, items }] : [];
  });
}
