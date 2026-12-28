import { expect, it } from 'vitest';
import { inferEmotions, type AiChatResponse } from '@laifos/core';
const signal = new AbortController().signal;

async function chat(): Promise<AiChatResponse> {
  return {
    provider: 'openai', model: 'demo', attempts: [], fallbackUsed: false,
    content: JSON.stringify({ emotions: [
      { label: 'Miedo', quote: 'oculto' },
      { label: 'Cansancio', quote: 'estoy cansado', triggerTags: { label: 'Dormí mal', quote: 'Dormí mal' },
        helpedBy: { label: 'Caminar', quote: 'Me ayudó caminar' } },
      { label: 'Cansado', quote: 'estoy cansado' },
      { label: 'Unknown', quote: 'estoy cansado' },
    ] }),
  };
}


it('deduplicates synonyms and drops unrelated or private quotes',async()=>{
  const predictions=await inferEmotions('Dormí mal y estoy cansado.',chat,signal);
  expect(predictions).toEqual([{ label: 'Agotamiento', quote: 'estoy cansado',
    evidence: { emotion: 'estoy cansado', triggerTags: 'Dormí mal' },
    details: { triggerTags: { label: 'Dormí mal', quote: 'Dormí mal' } } }]);
});

it('handles custom emotions and evidence without a matching preset', async () => {
  const [value] = await inferEmotions('sentí desamparo y apreté los puños', async () => ({
    ...await chat(), content: JSON.stringify({ emotions: [
      { label: 'Desamparo', quote: 'sentí desamparo', signals: { quote: 'apreté los puños' } },
    ] }),
  }), signal, ['desamparo']);
  expect(value.evidence.signals).toBe('apreté los puños');
  expect(value.details.signals).toBeUndefined();
});
