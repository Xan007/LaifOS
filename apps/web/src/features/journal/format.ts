import { JournalEmotion } from './types';

export const JOURNAL_TEXT_COLORS = [
  { label: 'Base', value: 'var(--ink)', swatch: 'var(--ink)' },
  {
    label: 'Arena',
    value: 'light-dark(oklch(0.45 0.09 55), oklch(0.78 0.09 55))',
    swatch: 'light-dark(oklch(0.45 0.09 55), oklch(0.78 0.09 55))',
  },
  {
    label: 'Musgo',
    value: 'light-dark(oklch(0.45 0.085 158), oklch(0.78 0.085 158))',
    swatch: 'light-dark(oklch(0.45 0.085 158), oklch(0.78 0.085 158))',
  },
  {
    label: 'Pizarra',
    value: 'light-dark(oklch(0.45 0.085 235), oklch(0.78 0.085 235))',
    swatch: 'light-dark(oklch(0.45 0.085 235), oklch(0.78 0.085 235))',
  },
  {
    label: 'Humo',
    value: 'light-dark(oklch(0.45 0.08 310), oklch(0.78 0.08 310))',
    swatch: 'light-dark(oklch(0.45 0.08 310), oklch(0.78 0.08 310))',
  },
] as const;

export function buildTemplateHtml(questions: string[]): string {
  if (questions.length === 0) return '<p></p>';
  return questions.map((q) => `<h2>${escapeHtml(q)}</h2><p></p>`).join('');
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function stripHtml(html: string): string {
  return html
    .replace(/<\/(p|h1|h2|h3|li|blockquote)>/gi, ' ')
    .replace(/<(?:br|hr)\b[^>]*>/gi, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim();
}

export function isHtmlEffectivelyEmpty(html: string): boolean {
  if (/<(?:img|hr|ul|ol|blockquote|h[1-3]|pre)\b/i.test(html)) return false;
  return stripHtml(html).length === 0;
}

export function formatEmotionLabels(
  emotionIds: string[],
  emotionById: Map<string, JournalEmotion>,
): string[] {
  return emotionIds.map((id) => emotionById.get(id)?.label).filter((x): x is string => Boolean(x));
}

export function formatEntryDateShort(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
  });
}

export function formatEntryDateLong(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  const formatted = date.toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
