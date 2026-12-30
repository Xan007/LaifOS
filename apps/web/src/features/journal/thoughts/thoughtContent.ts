import {
  inferRecentEmotionalContext,
  matchWritingsForMoment,
  serializeJournalHtml,
  type RecentEntryLike,
  type Thought,
} from '@laifos/core';

const HTML_TAG_RE = /<\/?(p|h[1-6]|ul|ol|li|blockquote|pre|code|strong|em|u|s|mark|a|br|hr|img|div|span)\b/i;

export function isHtmlContent(body: string): boolean {
  return HTML_TAG_RE.test(body);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function thoughtBodyToHtml(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) return '<p></p>';
  if (isHtmlContent(trimmed)) return trimmed;
  return trimmed
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br />')}</p>`)
    .join('');
}

export function thoughtBodyToPlainText(body: string): string {
  const trimmed = body.trim();
  if (!trimmed) return '';
  if (isHtmlContent(trimmed)) {
    return serializeJournalHtml(trimmed, false);
  }
  return trimmed.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function isThoughtBodyEmpty(body: string): boolean {
  return thoughtBodyToPlainText(body).length === 0;
}

function truncateLine(text: string, maxLength: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).trim()}…`;
}

function splitPlainLines(body: string): string[] {
  return thoughtBodyToPlainText(body)
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

export function getThoughtHeadline(
  thought: Pick<Thought, 'title' | 'readWhen'> & { body?: string },
  maxLength = 72,
): string {
  const title = thought.title.trim();
  if (title) return title;
  if (thought.body) {
    const firstLine = splitPlainLines(thought.body)[0];
    if (firstLine) return truncateLine(firstLine, maxLength);
  }
  const readWhen = thought.readWhen?.trim();
  if (readWhen) return readWhen;
  return 'Sin título';
}

export function getThoughtExcerpt(
  thought: Pick<Thought, 'title' | 'readWhen' | 'anchorQuote' | 'body'>,
  maxLength = 130,
): string {
  const hasExplicitTitle = thought.title.trim().length > 0;
  const anchor = thought.anchorQuote?.trim();
  if (anchor) return truncateLine(anchor, maxLength);

  const lines = splitPlainLines(thought.body);
  if (hasExplicitTitle) {
    const compact = lines.join(' ').trim();
    if (compact) return truncateLine(compact, maxLength);
    return thought.readWhen?.trim() ?? '';
  }

  // Untitled thought used its first body line as headline: show the remaining text or readWhen
  const rest = lines.slice(1).join(' ').trim();
  if (rest) return truncateLine(rest, maxLength);
  return thought.readWhen?.trim() ?? '';
}

export function searchThoughts(thoughts: readonly Thought[], rawQuery: string): Thought[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [...thoughts];
  return thoughts.filter((item) => {
    const postscriptsText = (item.postscripts ?? []).map((ps) => ps.text).join(' ');
    const hay = [
      item.title,
      item.readWhen ?? '',
      item.anchorQuote ?? '',
      thoughtBodyToPlainText(item.body),
      postscriptsText,
      ...(item.linkedTriggers ?? []),
      ...(item.topics ?? []),
      ...(item.linkedEmotions ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return hay.includes(q);
  });
}

export function resolveMoment(entries: readonly RecentEntryLike[], catalog: readonly { id: string; label: string }[]) {
  const labels = new Map(catalog.map((item) => [item.id, item.label]));
  return inferRecentEmotionalContext(
    entries.map((entry) => ({
      ...entry,
      emotions: entry.emotions?.map((value) => labels.get(value) ?? value),
    })),
  );
}

export function pickTodaySuggestedThought(
  thoughts: readonly Thought[],
  entries: readonly RecentEntryLike[],
  catalog: readonly { id: string; label: string }[] = [],
  lowEnergy = false,
): Thought | null {
  const active = thoughts.filter((item) => !item.deletedAt && item.rereadMode !== 'manual');
  if (!active.length) return null;
  const moment = resolveMoment(entries, catalog);
  const today = moment.source === 'today';
  const match = matchWritingsForMoment(
    {
      emotions: today ? moment.emotions : [],
      triggers: today ? moment.triggers : [],
      queryText: today ? moment.queryText || undefined : undefined,
      lowEnergy,
      limit: 1,
    },
    active,
  )[0];
  if (match) return match.thought;
  const ongoing = active.find((item) => item.rereadMode === 'untilReady');
  if (ongoing || today || lowEnergy) return ongoing ?? null;
  return active.find((item) => item.pinned) ?? null;
}

export function formatThoughtDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(date);
}
