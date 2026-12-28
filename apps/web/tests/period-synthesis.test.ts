import {expect,it,vi} from 'vitest';
import {analyzePeriod,compareReading,fingerprint,periodEntries,periodPlan} from '../src/lib/ai/period';
import type { JournalEntry } from '../src/features/journal/types';
import type { AiChatRequest } from '@laifos/core';

const input:JournalEntry[]=Array.from({length:25},(_,i)=>({
  id:String(i),date:'2026-01-'+String(i+1).padStart(2,'0'),title:'Notas '+i,updatedAt:'v1',
  emotions:i?['enojado','rabia','custom:Enojo']:[],contentHtml:'<p>Hoy cambiaron el turno '+i+'.</p><blockquote>Párrafo privado: oculto</blockquote>',
  templateId:'libre',forReread:false,concepts:[],
})).reverse();
const rows=periodEntries(input,[],'all',new Date(2026,1,1));
const plan=periodPlan('30d',rows);
const signal=new AbortController().signal;
const data={overview:'Hubo varios cambios de turno. No queda claro cómo te afectaron.',recurringPatterns:[],
  overviewEvidence:[{entryId:'0',date:rows[0].date,title:rows[0].title,shortQuote:rows[0].text}],
  whatActuallyHelps:[],practicalNextSteps:[],blindSpotsOrQuestions:[]};

it('packs real text in chronological order and sends exactly the single preview',async()=>{
  expect(rows).toHaveLength(25);
  expect(rows[0].entryId).toBe('0');
  expect(rows[1].emotions).toEqual(['Enojo']);
  expect(input[0].emotions).toHaveLength(3);
  expect(plan.messages[0]).not.toMatch(/oculto|Anotaste|Aún no se repite/);
  expect(JSON.parse(plan.messages[0]).entries).toEqual(rows);
  const chat=vi.fn().mockResolvedValue({content:JSON.stringify(data)});
  expect((await analyzePeriod(plan,chat,signal)).analysis).toEqual(data);
  expect(chat).toHaveBeenCalledTimes(1);
  expect(chat.mock.calls[0][0].messages[0].content).toBe(plan.messages[0]);
});
it('excludes private-only and older entries and keeps unlabelled writing',()=>{
  const privateRow={...input[0],contentHtml:'<blockquote>Párrafo privado: oculto</blockquote>'};
  const entries=periodEntries([...input,privateRow],[],'14d',new Date(2026,0,25));
  expect(periodPlan('14d',entries).entries).toHaveLength(14);
  expect(plan.entries[0].emotions).toEqual([]);
});
it('splits only above 35 and reviews the final extracts before synthesis',async()=>{
  const entries=[...rows,...rows.map(e=>({...e,entryId:e.entryId+'b'}))];
  expect(periodPlan('all',entries.slice(0,35)).split).toBe(false);
  const chat=vi.fn(async(req:AiChatRequest)=>({content:JSON.stringify(req.systemPrompt?.includes('recurringPatterns')?data:{extracts:[]}),
    provider:'openai' as const,model:'demo',attempts:[],fallbackUsed:false}));
  const first=await analyzePeriod(periodPlan('all',entries),chat,signal);
  expect(chat).toHaveBeenCalledTimes(2);
  expect(first.review?.entries).toHaveLength(50);
  expect((await analyzePeriod(first.review!,chat,signal)).analysis).toEqual(data);
  expect(chat).toHaveBeenCalledTimes(3);
});
it('scopes cached results by period and full text including omitted passages',async()=>{
  const long={...rows[0],text:'a'.repeat(1700)};
  const changed={...long,text:long.text.slice(0,500)+'z'+long.text.slice(501)};
  expect(periodPlan('all',[long]).messages).toEqual(periodPlan('all',[changed]).messages);
  const saved={...await fingerprint('all',[long]),analysis:data};
  expect(compareReading(await fingerprint('all',[long]),saved).analysis).toEqual(data);
  expect(compareReading(await fingerprint('14d',[long]),saved).analysis).toBeUndefined();
  expect(compareReading(await fingerprint('all',[changed]),saved)).toEqual({changed:1,analysis:undefined});
  expect(compareReading(await fingerprint('all',[long,rows[1]]),saved).changed).toBe(1);
  expect(compareReading(await fingerprint('all',[]),saved).analysis).toBeUndefined();
});
it('aborts stalled calls manually or after 35 seconds and rejects malformed JSON',async()=>{
  const chat=vi.fn().mockImplementation(()=>new Promise(()=>{}));
  const controller=new AbortController();
  const work=analyzePeriod(plan,chat,controller.signal);
  controller.abort();
  await expect(work).rejects.toMatchObject({name:'AbortError'});
  expect(chat.mock.calls[0][0].signal.aborted).toBe(true);
  vi.useFakeTimers();
  try {
    const timeout=expect(analyzePeriod(plan,chat,signal)).rejects.toMatchObject({name:'TimeoutError'});
    await vi.advanceTimersByTimeAsync(35000);
    await timeout;
  } finally {vi.useRealTimers();}
  await expect(analyzePeriod(plan,vi.fn().mockResolvedValue({content:'{' }),signal)).rejects.toThrow();
});
