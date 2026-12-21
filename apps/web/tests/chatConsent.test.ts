import { expect, it } from 'vitest';
import { ChatConsent } from '../src/features/chat/chatConsent';

it('only reuses the exact history within the same session, route and thread', () => {
  const grants = new ChatConsent();
  const question = [{ role: 'user', content: 'Hola' }] as const;
  const history = [...question, { role: 'assistant', content: 'Listo' }] as const;
  expect(grants.covers('a', 'model', [])).toBe(true);
  grants.remember('a', 'model', question);
  expect(grants.covers('a', 'model', question)).toBe(true);
  expect(grants.covers('a', 'model', history)).toBe(false);
  grants.remember('a', 'model', question, 'Listo');
  expect(grants.covers('a', 'model', history)).toBe(true);
  expect(grants.covers('a', 'other', history)).toBe(false);
  expect(grants.covers('b', 'model', history)).toBe(false);
  expect(grants.covers('a', 'model', [...question, { role: 'user', content: 'Listo' }])).toBe(false);
  expect(grants.covers('a', 'model', [...question, { role: 'assistant', content: 'Nuevo' }])).toBe(false);
  expect(new ChatConsent().covers('a', 'model', history)).toBe(false);
  grants.forget('a');
  expect(grants.covers('a', 'model', history)).toBe(false);
});
