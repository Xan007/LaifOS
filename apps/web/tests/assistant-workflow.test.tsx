import { createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { chatThreadSchema } from '@laifos/core';
import { ChatComposer } from '../src/features/chat/ChatComposer';
import { journalContext, isLegacySeed } from '../src/features/vault/hooks/vaultChatHelpers';
import { isPasskeySupported } from '../src/features/vault/passkeyUnlock';
import { withDeadline } from '../src/lib/requestDeadline';

afterEach(() => vi.useRealTimers());

it('keeps reading, questions and linked context on the thread without creating user speech', () => {
  const context = journalContext({entryId:'journal-1',title:'Paseo',daySummary:'Caminé',excerpt:'Más texto',
    aiSummary:'Saliste a caminar.',questions:['¿Dónde?', '¿Dónde?']});
  const now = new Date().toISOString();
  const thread = chatThreadSchema.parse({...context,id:'thread-1',createdAt:now,updatedAt:now});
  expect(thread).toMatchObject({sourceEntryId:'journal-1',journalContext:'Caminé',reading:'Saliste a caminar.',questions:['¿Dónde?']});
  expect(thread).not.toHaveProperty('role');
  expect(isLegacySeed({id:'seed',threadId:thread.id,role:'user',createdAt:now,
    content:'Quiero seguir hablando sobre esta entrada: "Paseo".',citedRefs:[{kind:'journal',id:'journal-1',label:'Paseo'}]})).toBe(true);
});

it('keeps attachment, message and stop in the same form', () => {
  const html = renderToStaticMarkup(<ChatComposer inputRef={createRef()} value="" onChange={vi.fn()}
    onSubmit={vi.fn()} generating onStop={vi.fn()}/>);
  expect(html).toMatch(/<form[^]*Adjuntar texto[^]*textarea[^]*Detener respuesta[^]*<\/form>/);
});

it('interrupts hung providers and forwards manual cancellation', async () => {
  vi.useFakeTimers();
  const controller = new AbortController();
  const run = vi.fn((_signal: AbortSignal) => new Promise<never>(()=>{}));
  const timeout = expect(withDeadline(controller.signal,30000,run)).rejects.toMatchObject({name:'TimeoutError'});
  await vi.advanceTimersByTimeAsync(30000);
  await timeout;
  expect(run.mock.calls[0][0].aborted).toBe(true);
  const canceled = withDeadline(controller.signal,30000,run);
  controller.abort();
  await expect(canceled).rejects.toMatchObject({name:'AbortError'});
  expect(vi.getTimerCount()).toBe(0);
});

it('keeps passwords available without a WebAuthn runtime',()=>expect(isPasskeySupported()).toBe(false));
