// @vitest-environment node
import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { EncryptedRepo, IndexedDbVaultAdapter, journalEntrySchema, morningPrompt } from '@laifos/core';
import { greetingFor, greetingPrompt, parseGreetings, readMorningContext } from '../src/features/today/morningGreetings';

describe('morning greetings', () => {
  const start = '2026-02-27';
  const lines = ['Agua', 'Ventana', 'Luz', 'Pies', 'Hombros', 'Cielo', 'Cortina'];

  it('uses approved speech only inside the reviewed week', () => {
    const week = { start, lines, approvedRoute: 'test' };
    expect(greetingFor('2026-03-01', week)).toEqual({ text: 'Luz', approvedRoute: 'test' });
    expect(greetingFor('2026-03-05', week).text).toBe('Cortina');
    for (const date of ['2026-02-26', '2026-03-06']) {
      expect(greetingFor(date, week)).toEqual({ text: morningPrompt(date).text, approvedRoute: undefined });
    }
  });

  it('accepts seven distinct short lines and rejects repeated or verbose responses', () => {
    expect(parseGreetings(lines.join('\n'), start)).toEqual(lines);
    expect(parseGreetings(lines.slice(1).join('\n'), start)).toBeNull();
    expect(parseGreetings([...lines.slice(1), 'luz'].join('\n'), start)).toBeNull();
    expect(parseGreetings([...lines.slice(1), 'dos '.repeat(19)].join('\n'), start)).toBeNull();
  });

  it('searches only today and yesterday and respects private paragraphs', async () => {
    const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    const repo = new EncryptedRepo(new IndexedDbVaultAdapter(crypto.randomUUID()), () => key);
    for (const [id, date, plainText] of [
      ['old', '2026-02-25', 'Fuera de rango'],
      ['previous', '2026-02-26', 'Leí junto a la ventana'],
      ['hidden', start, 'Párrafo privado: reservado'],
      ['current', start, 'Un paseo'],
    ]) {
      const createdAt = new Date(date + 'T12:00:00').toISOString();
      await repo.put('journal_entry', journalEntrySchema, {
        id, createdAt, updatedAt: createdAt, title: '', emotions: ['calma'], toReread: false,
        content: { plainText, doc: {} },
      });
    }
    const context = await readMorningContext(repo, start);
    expect(context).toContain('calma');
    expect(context).toContain('Un paseo');
    expect(context).toContain('ventana');
    expect(context).not.toMatch(/reservado|rango/);
    expect(greetingPrompt(start, '')).not.toContain(context);
    expect(greetingPrompt(start, context)).toContain(context);
  });
});
