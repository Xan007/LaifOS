import type { JournalEntry } from '@laifos/core';

export function htmlToPlainText(html: string): string {
  if (typeof document === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const el = document.createElement('template');
  el.innerHTML = html;
  return (el.content.textContent ?? '').replace(/\s+/g, ' ').trim();
}

export function extractEntryHtml(entry: JournalEntry): string {
  const rawHtml = entry.content.doc.html;
  return typeof rawHtml === 'string'
    ? rawHtml
    : '<p>' + entry.content.plainText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</p>';
}

export function hasJournalEntryContent(entry: JournalEntry): boolean {
  return Boolean(
    entry.title.trim() ||
    entry.content.plainText.trim() ||
    entry.emotions.length > 0 ||
    entry.cover?.ref ||
    entry.sticker?.ref ||
    (entry.emotionCheckIns?.length ?? 0) > 0,
  );
}

export function journalEntryFingerprint(entry: JournalEntry): string {
  return JSON.stringify({
    title: entry.title,
    plainText: entry.content.plainText,
    html: typeof entry.content.doc.html === 'string' ? entry.content.doc.html : '',
    emotions: entry.emotions,
    analysis: entry.analysis,
    analysisHash: entry.analysisHash,
    emotionCheckIns: entry.emotionCheckIns ?? [],
    templateId: entry.templateId ?? '',
    toReread: entry.toReread,
    createdAt: entry.createdAt,
    cover: entry.cover?.ref ?? '',
    sticker: entry.sticker?.ref ?? '',
    aiSummary: entry.aiSummary ?? '',
    aiReflection: entry.aiReflection ?? null,
    daySummary: entry.daySummary ?? '',
    aiOpinion: entry.aiOpinion ?? null,
  });
}
