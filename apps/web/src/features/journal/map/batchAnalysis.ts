import { getRangeCutoff, inferEmotions, isUnsureEmotion, serializeTiptapDoc, verifiedExcerpts,
  type EmotionCheckIn, type EmotionRange } from '@laifos/core';
import type { JournalEmotion, JournalEntry } from '../types';
import { canonicalEmotionKey, findEmotionCheckIn } from '../emotions/emotionCheckIn';

export interface BatchActions {
  updateEntry: (id: string, patch: Partial<JournalEntry>) => void;
  createEmotion: (label: string) => JournalEmotion;
}

export function reviewEntries(
  entries: readonly JournalEntry[], range: EmotionRange, catalog: readonly JournalEmotion[], now = new Date(),
) {
  const cutoff = getRangeCutoff(range, now);
  const byId = new Map(catalog.map(({ id, label }) => [id, label]));
  return entries.flatMap((entry) => {
    if (cutoff !== null && Date.parse(entry.date + 'T12:00:00') < cutoff) return [];
    const checks = entry.emotionCheckIns ?? [];
    const names = [...entry.emotions.map((id) => byId.get(id) ?? id.replace(/^custom:/, '')), ...checks.map((c) => c.emotion)];
    const labels = [...new Map(names.filter((name) => !isUnsureEmotion(name)).map((name) => [canonicalEmotionKey(name), name])).values()];
    if (names.length && !labels.length) return [];
    const body = serializeTiptapDoc({ ...entry.contentDoc, html: entry.contentHtml }, { excludePrivateBlocks: true }).trim();
    return body ? [{ id: entry.id, date: entry.date, title: entry.title, updatedAt: entry.updatedAt, body, labels, checks }] : [];
  }).sort((a, b) => b.date.localeCompare(a.date));
}

export type Candidate = ReturnType<typeof reviewEntries>[number];
type Prediction = Awaited<ReturnType<typeof inferEmotions>>[number];
export type BatchResult = { entry: Candidate; predictions: Prediction[]; failed?: boolean };

export async function analyzeBatch(
  entries: Candidate[], chat: Parameters<typeof inferEmotions>[1], signal: AbortSignal,
  progress: (results: BatchResult[]) => void,
) {
  const results: BatchResult[] = [];
  for (const entry of entries) {
    signal.throwIfAborted();
    try {
      const candidates = await inferEmotions(entry.body, chat, signal, entry.labels);
      const predictions = candidates.filter(({ label, evidence, details }) => {
        if (!entry.labels.length) return true;
        const existing = findEmotionCheckIn(entry.checks, label);
        if (existing?.signals.length || existing?.note?.trim()) delete details.signals;
        if (existing?.triggerTags?.length || existing?.triggerNote?.trim()) delete details.triggerTags;
        if (existing?.helpedBy?.length || existing?.helpedNote?.trim()) delete details.helpedBy;
        const prior = verifiedExcerpts(entry.body, existing?.evidence);
        return Object.keys(details).length || Object.entries(evidence).some(([field, quote]) =>
          field !== 'emotion' && quote !== prior[field as keyof typeof prior]);
      });
      results.push({ entry, predictions });
    } catch {
      signal.throwIfAborted();
      results.push({ entry, predictions: [], failed: true });
    }
    progress([...results]);
    if (results.length >= 2 && results.slice(-2).every((result) => result.failed)) break;
  }
  return results;
}

export function applyBatch(
  results: BatchResult[], current: Candidate[], catalog: readonly JournalEmotion[], actions: BatchActions,
) {
  const lookup = new Map(current.map((item) => [item.id, item]));
  const known = new Map(catalog.map((item) => [canonicalEmotionKey(item.label), item]));
  const confirmedAt = new Date().toISOString();
  let saved = 0;
  for (const { entry, predictions } of results) {
    const latest = lookup.get(entry.id);
    if (!predictions.length || latest?.updatedAt !== entry.updatedAt || latest.body !== entry.body) continue;
    if (JSON.stringify([latest.labels, latest.checks]) !== JSON.stringify([entry.labels, entry.checks])) continue;
    const emotions: string[] = [];
    const checks = [...latest.checks];
    for (const { label, details, evidence } of predictions) {
      const key = canonicalEmotionKey(label);
      const previous = findEmotionCheckIn(checks, label);
      if (!previous && checks.length >= 30) continue;
      if (!entry.labels.length) {
        const emotion = known.get(key) ?? actions.createEmotion(label);
        known.set(key, emotion);
        emotions.push(emotion.id);
      }
      const next: EmotionCheckIn = {
        emotion: entry.labels.length ? label : known.get(key)?.label ?? label, confirmedAt, signals: [],
        ...(!entry.labels.length ? { inferred: true as const } : {}),
        ...previous,
        evidence: { ...verifiedExcerpts(entry.body, previous?.evidence), ...evidence },
      };
      if (details.signals && !next.signals.length && !next.note) next.signals = [details.signals.label];
      if (details.triggerTags && !next.triggerTags?.length && !next.triggerNote) next.triggerTags = [details.triggerTags.label];
      if (details.helpedBy && !next.helpedBy?.length && !next.helpedNote) next.helpedBy = [details.helpedBy.label];
      if (previous) checks[checks.indexOf(previous)] = next;
      else checks.push(next);
    }
    if (checks.length === latest.checks.length && checks.every((item, i) => latest.checks[i] === item)) continue;
    actions.updateEntry(entry.id, { ...(emotions.length ? { emotions } : {}), emotionCheckIns: checks });
    saved++;
  }
  return saved;
}
