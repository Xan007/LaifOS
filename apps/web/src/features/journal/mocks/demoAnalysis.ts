import type { PeriodEntry, AiChatRequest, AiChatResponse } from '@laifos/core';

export async function demoAnalysis(request: AiChatRequest): Promise<AiChatResponse> {
  const patterns = request.systemPrompt?.includes('"observations"');
  const details = request.systemPrompt?.includes('Extrae detalles');
  const message = request.messages[0];
  const match = message?.role === 'user' && message.content.split('\n').find((line) => line.includes('coincidieron en '));
  const batch = request.systemPrompt?.includes('Infiere las emociones');
  const body = message?.role === 'user' ? message.content : '';
  const example = /cansad[oa]|dormí mal|agotad[oa]/i.exec(body) ?? /en paz|tranquil[oa]/i.exec(body);
  const suggestThought = body.includes('De mí para mí');
  const rescueThought = Boolean(request.systemPrompt?.includes('thoughtId'));
  const firstCandidateId = /\[id:\s*([^\]]+)\]/.exec(body)?.[1]?.trim() ?? /"thoughtId"\s*:\s*"([^"]+)"/.exec(body)?.[1];
  const period = request.systemPrompt?.includes('recurringPatterns');
  const output = period ? demoPeriod(JSON.parse(body).entries) : request.systemPrompt?.includes('dos herramientas distintas') ? {tools:[0,1],situation:0,history:0} : rescueThought ? {
    recommendations: firstCandidateId ? [{
      thoughtId: firstCandidateId,
      reason: 'Tus propias palabras aquí te ayudan a bajar la presión de este momento.',
    }] : [],
  } : suggestThought ? {
    readWhen: 'Cuando necesito recordar que puedo ir más despacio',
    linkedEmotions: ['Agobio', 'Cansancio'],
    linkedTriggers: ['baja energía', 'ritmo acelerado'],
    topics: ['ritmo', 'autoexigencia'],
    tinyStep: 'Toma un respiro y elige una sola cosa pequeña para hoy.',
    recommendedMode: 'context',
  } : batch ? {
    emotions: example ? [{ label: /en paz|tranquil/i.test(example[0]) ? 'Calma' : 'Cansancio', quote: example[0], triggerTags: { label: "Dormí mal", quote: "Dormí mal" }, action: "me quedé en casa" }] : [],
  } : details ? {
    signals: { label: 'Pesadez', quote: 'Con el cuerpo pesado' },
    triggerTags: { label: 'Dormí mal', quote: 'Dormí mal' },
    helpedBy: { label: 'Caminar', quote: 'Me ayudó caminar' },
  } : patterns ? {
    observations: [match || 'Todavía no hay coincidencias en días distintos.'],
    experiment: 'La próxima vez, anota qué ocurrió justo antes y qué te ayudó después.',
  } : {
    reflection: 'Parece que hay una diferencia entre terminar el día y poder descansar.',
    questions: ['¿En qué momento cambió el ritmo?'],
    titles: ['Un cambio de ritmo', 'Al final de la tarde'],
    emotions: [{ label: 'Alegría' }, { label: 'Ansiedad' }, { label: 'Curiosidad' }],
    memorySummary: 'La entrada habla de un cambio de ritmo.',
  };
  await new Promise<void>((resolve) => window.setTimeout(resolve, 450));
  request.signal?.throwIfAborted();
  return { content: JSON.stringify(output), provider: 'openai', model: 'demo', attempts: [], fallbackUsed: false };
}

function demoPeriod(entries:PeriodEntry[]) {
  const source=entries.find(e=>e.text.includes('Con el cuerpo pesado pero la cabeza bastante más quieta'));
  if (!source) return {};
  const {entryId,date,title}=source;
  return {
    overview:'En una de las tardes distinguiste el cansancio del cuerpo del ruido en la cabeza. Pudiste bajar el ritmo aunque aún quedaran pendientes.',
    overviewEvidence:[{entryId,date,title,shortQuote:'Con el cuerpo pesado pero la cabeza bastante más quieta'}],
    recurringPatterns:[],practicalNextSteps:[],
    whatActuallyHelps:[{text:'Te sirvió dejar parte de la lista para la semana siguiente.',
      evidence:[{entryId,date,title,shortQuote:'Me sirvió recordar que no hace falta resolver toda la lista antes del lunes.'}]}],
    blindSpotsOrQuestions:['¿Qué te permitió dejar el resto para la semana siguiente?'],
  };
}
