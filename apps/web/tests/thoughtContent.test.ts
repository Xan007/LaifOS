import { describe, expect, it } from 'vitest';
import { inferRecentEmotionalContext } from '@laifos/core';
import { getDemoRecentEntries } from '../src/features/journal/thoughts/mocks/thoughts';
import {
  getThoughtExcerpt,
  getThoughtHeadline,
  isHtmlContent,
  isThoughtBodyEmpty,
  thoughtBodyToHtml,
  thoughtBodyToPlainText,
} from '../src/features/journal/thoughts/thoughtContent';

describe('thoughtContent', () => {
  it('detects HTML vs plain text bodies', () => {
    expect(isHtmlContent('<p>Hola mundo</p>')).toBe(true);
    expect(isHtmlContent('Hola mundo')).toBe(false);
  });

  it('converts legacy plain text to escaped HTML paragraphs', () => {
    const html = thoughtBodyToHtml('Primera línea\nsegunda línea\n\n<script>alert(1)</script>');
    expect(html).toBe('<p>Primera línea<br />segunda línea</p><p>&lt;script&gt;alert(1)&lt;/script&gt;</p>');
  });

  it('converts Tiptap HTML back to plain text and excerpts without tags', () => {
    const html = '<p>Hoy fue un día <strong>pesado</strong></p><blockquote><p>Pero sigo aquí.</p></blockquote>';
    const plain = thoughtBodyToPlainText(html);
    expect(plain).toContain('Hoy fue un día pesado');
    expect(plain).toContain('Pero sigo aquí.');
    expect(plain).not.toContain('<p>');
    expect(getThoughtExcerpt({ title: 'Nota', readWhen: undefined, anchorQuote: undefined, body: html })).toContain('Hoy fue un día pesado');
  });

  it('detects empty bodies and picks readable headline', () => {
    expect(isThoughtBodyEmpty('<p></p>')).toBe(true);
    expect(isThoughtBodyEmpty('   ')).toBe(true);
    expect(isThoughtBodyEmpty('<p>Hola</p>')).toBe(false);
    expect(getThoughtHeadline({ title: '', readWhen: 'Cuando sobrepienso de noche' })).toBe('Cuando sobrepienso de noche');
  });

  it('infers recent emotional context from demo recent entries', () => {
    const now = new Date('2026-12-23T12:00:00.000Z');
    const context = inferRecentEmotionalContext(getDemoRecentEntries(now), now);
    expect(context.source).toBe('recent_days');
    expect(context.emotions.length).toBeGreaterThan(0);
    expect(context.label).toBe('Por cómo han ido estos últimos días');
  });
});
