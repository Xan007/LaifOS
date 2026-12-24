import { serializeJournalHtml, type Thought } from '@laifos/core';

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

export function getThoughtHeadline(thought: Pick<Thought, 'title' | 'readWhen'>): string {
  const title = thought.title.trim();
  if (title) return title;
  const readWhen = thought.readWhen?.trim();
  if (readWhen) return readWhen;
  return 'Escrito sin título';
}

export function getThoughtExcerpt(thought: Pick<Thought, 'title' | 'readWhen' | 'anchorQuote' | 'body'>, maxLength = 130): string {
  const source = thought.anchorQuote?.trim() || thoughtBodyToPlainText(thought.body);
  const compact = source.replace(/\s+/g, ' ').trim();
  if (!compact) return thought.title.trim() ? '' : thought.readWhen?.trim() ?? '';
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, maxLength - 1).trim()}…`;
}

export function formatThoughtDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short' }).format(date);
}
