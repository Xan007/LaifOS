import type { HabitRootAiContext } from '../habits/rootIdeas';

export const DEMO_HABIT_ROOT_AI: HabitRootAiContext = {
  hasConfiguredModel: true,
  fullAuto: false,
  modelSummary: 'Simulación local',
  runChat: async (request) => {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 350));
    request.signal?.throwIfAborted();
    const isStartBridge = Boolean(request.systemPrompt?.includes('"mode":"action"'));
    const isPhase2 = Boolean(request.systemPrompt?.includes('EXACTAMENTE 2 ideas'));
    const body = request.messages[0]?.role === 'user' ? request.messages[0].content : '';
    const answerMatch = /Respuesta del usuario:\s*(.+)/i.exec(body)?.[1]?.trim() ?? '';
    const output = isStartBridge
      ? {
          mode: 'action',
          microStep: 'Levántate un momento, llena un vaso pequeño y da tres sorbos sin volver al PC todavía.',
          durationMinutes: 3,
          anchorLine: 'Tres minutos ahora para llegar con más energía y despejar la cabeza.',
        }
      : isPhase2
        ? {
            ideas: [
              {
                title: 'Ajuste de entorno',
                experimentText: answerMatch
                  ? `Preparar lo mínimo desde antes para que «${answerMatch.slice(0, 40)}» pese menos.`
                  : 'Dejar el primer paso visible y listo en mi espacio.',
                whyFitsContext: 'Reduce la fricción justo en el contexto que describiste.',
              },
              {
                title: 'Versión más suave',
                experimentText: 'Hacer solo 3 minutos cuando note la resistencia y darlo por válido.',
                whyFitsContext: 'Baja la exigencia en días pesados sin romper el hábito.',
              },
            ],
            suggestedContextNote: answerMatch ? answerMatch.slice(0, 120) : undefined,
          }
        : {
            question: '¿Qué parte del espacio, horario o energía te suele frenar justo antes de empezar?',
            focusAngle: 'environment',
            quickHints: ['Poco espacio', 'Llego sin energía', 'De noche me cuesta'],
          };
    return {
      content: JSON.stringify(output),
      provider: 'openai',
      model: 'demo',
      attempts: [],
      fallbackUsed: false,
    };
  },
};
