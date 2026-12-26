import { createRef } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { chatThreadSchema, type AiChatResponse } from '@laifos/core';
import { ChatComposer } from '../src/features/chat/ChatComposer';
import { journalContext, isLegacySeed } from '../src/features/vault/hooks/vaultChatHelpers';
import { isPasskeySupported } from '../src/features/vault/passkeyUnlock';
import { withDeadline } from '../src/lib/requestDeadline';
import { analyzeBatch, applyBatch, reviewEntries } from '../src/features/journal/map/batchAnalysis';
import type { JournalEntry } from '../src/features/journal/types';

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

const entry: JournalEntry = { id:'entry',date:'2026-04-05',updatedAt:'1',title:'Paseo',contentHtml:'<p>Caminé un rato.</p>',
  emotions:[],concepts:[],forReread:false,templateId:'libre' };

it('retries malformed output, stores even a valid empty review, and invalidates only changed text',async()=>{
  vi.useFakeTimers();
  const entries = reviewEntries([entry],'all',[]);
  const reply = (content:string):AiChatResponse=>({content,provider:'openai',model:'demo',attempts:[],fallbackUsed:false});
  const chat = vi.fn().mockResolvedValueOnce(reply('{')).mockResolvedValueOnce(reply('Texto {"emotions":[]} fin'));
  const work = analyzeBatch(entries,chat,new AbortController().signal,vi.fn());
  await vi.advanceTimersByTimeAsync(351);
  const results = await work;
  const updateEntry = vi.fn();
  expect(applyBatch(results,entries,[],{updateEntry,createEmotion:vi.fn()})).toBe(1);
  const saved = {...entry,...updateEntry.mock.calls[0][1]};
  const next = reviewEntries([saved,{...saved,id:'other',contentHtml:'<p>Cambió</p>'}],'all',[]);
  expect(next.filter(e=>e.pending).map(e=>e.id)).toEqual(['other']);
  expect(chat).toHaveBeenCalledTimes(2);
});

it('settles a stalled batch after two bounded attempts',async()=>{
  vi.useFakeTimers();
  const run = vi.fn(()=>new Promise<never>(()=>{}));
  const work = analyzeBatch(reviewEntries([entry],'all',[]),run,new AbortController().signal,vi.fn());
  await vi.advanceTimersByTimeAsync(50351);
  expect((await work)[0].failed).toBe(true);
  expect(run).toHaveBeenCalledTimes(2);
});

it('keeps passwords available without a WebAuthn runtime',()=>expect(isPasskeySupported()).toBe(false));
