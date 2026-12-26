import { normalizeAndDeduplicateAnalysis, type MapAnalysis } from '@laifos/core';
import type { Candidate } from './batchAnalysis';
import type { Moment } from './episodes';
import { findEmotionCheckIn } from '../emotions/emotionCheckIn';

export function momentReading(row: Moment, entry?: Candidate, forPeriod = false): MapAnalysis {
  const matches = row.matches;
  const full = !forPeriod || row.labels.length === matches.length;
  const reading = full ? entry?.analysis : undefined;
  const evidence = matches.map(c => findEmotionCheckIn(entry?.checks ?? [], c.label)?.evidence);
  const quote = evidence.flatMap(e => [e?.emotion,e?.action,e?.thought,e?.triggerTags,e?.signals,e?.helpedBy,e?.impact,e?.worse])
    .find(value => value && value.length <= 140 && entry?.body.includes(value));
  const facts = {
    emotions: matches.map(c => c.label),
    trigger: reading?.trigger ?? matches.flatMap(c => [...c.triggerTags,c.triggerNote]).find(Boolean),
    reaction: reading?.reaction ?? matches.flatMap(c => [...c.signals,c.note]).find(Boolean),
    whatHelped: matches.flatMap(c => [...c.helpedBy,c.helpedNote]).find(Boolean) ?? reading?.whatHelped,
  };
  if (forPeriod) return facts;
  return normalizeAndDeduplicateAnalysis({
    ...facts, emotions: row.labels, narrativeSummary: reading?.narrativeSummary, keyQuote: reading?.keyQuote ?? quote,
  }, entry?.body ?? '');
}

export function EntryReading({ reading }: { reading: MapAnalysis }) {
  const text = reading.narrativeSummary || [
    reading.trigger && 'Pasó antes — ' + reading.trigger,
    reading.reaction && 'Lo que notaste — ' + reading.reaction,
    reading.whatHelped && 'Te ayudó — ' + reading.whatHelped,
  ].filter(Boolean).join('. ');
  return <div className="max-w-prose space-y-3 py-3 leading-relaxed [overflow-wrap:anywhere]">
    {text && <p>{text}</p>}
    {reading.keyQuote && <blockquote className="border-l-2 border-[var(--accent)] pl-4 text-sm text-[var(--ink-soft)]">{reading.keyQuote}</blockquote>}
    {!text && !reading.keyQuote && <p className="text-sm text-[var(--ink-soft)]">Solo registraste la emoción.</p>}
  </div>;
}
