import type { TrainingAiContext } from '../types';

export const DEMO_TRAINING_AI: TrainingAiContext = {
  hasConfiguredModel: true,
  modelSummary: 'Simulación local',
  runChat: async (request) => {
    await new Promise<void>((resolve) => window.setTimeout(resolve, 350));
    request.signal?.throwIfAborted();
    const sys = request.systemPrompt ?? '';
    let output: unknown;
    if (sys.includes('instrucciones de estilo')) {
      output = 'Usa un tono cercano y habla en frases breves. Deja espacio entre avisos.';
    } else if (sys.includes('solo el fragmento')) {
      output = 'Elige una de las ideas del primer párrafo y fíjate en el ejemplo de la guía.';
    } else if (sys.includes('voz guía')) {
      output = {
        halfway: ['Ya va la mitad.'], tenSec: ['Quedan diez.'], restStarts: ['Toca descansar.'],
        workStarts: ['Empieza cuando estés listo.'], exerciseIntros: {}, outro: 'Sesión terminada.',
      };
    } else if (sys.includes('wiki personal')) {
      output = {
        title: 'Cómo repartir series sin pasarte',
        category: 'routines',
        content:
          'Empieza con 2 o 3 series por ejercicio y descansa entre 60 y 90 segundos.\n\nSi la técnica se rompe pronto, no hace falta forzar: guarda energía para la siguiente sesión.',
      };
    } else if (sys.includes('EXACTAMENTE 1 pregunta')) {
      output = {
        question: '¿Qué equipo tienes a mano y cuántos minutos reales te gustaría dedicar por sesión?',
        quickHints: ['Solo suelo, 20 min', 'Barra y suelo, 30 min', 'Algo muy suave'],
      };
    } else if (sys.includes('Propón 2 o 3 rutinas')) {
      output = {
        summary: 'Te armé dos bloques sencillos para alternar sin presión.',
        templates: [
          {
            name: 'Empuje suave',
            notes: 'Enfoque controlado para días de poca energía.',
            exercises: [
              { exerciseId: 'ex-incline-pushup', targetSets: 2, targetRepsOrSec: 8, restSeconds: 75 },
              { exerciseId: 'ex-plank', targetSets: 2, targetRepsOrSec: 25, restSeconds: 60 },
            ],
          },
          {
            name: 'Tirón y piernas',
            notes: 'Alterna espalda y piernas sin saturar hombros.',
            exercises: [
              { exerciseId: 'ex-australian-row', targetSets: 3, targetRepsOrSec: 8, restSeconds: 90 },
              { exerciseId: 'ex-squat', targetSets: 3, targetRepsOrSec: 10, restSeconds: 75 },
            ],
          },
        ],
      };
    } else {
      output = {
        summary: 'Bajamos el volumen a una versión tranquila para cuidar el cuerpo hoy.',
        suggestionNote: 'Haz solo 2 series cómodas sin llegar al fallo.',
        exercises: [
          { exerciseId: 'ex-incline-pushup', targetSets: 2, targetRepsOrSec: 8, restSeconds: 75, note: 'Versión más suave' },
          { exerciseId: 'ex-plank', targetSets: 2, targetRepsOrSec: 25, restSeconds: 60 },
        ],
      };
    }
    return { content: typeof output === 'string' ? output : JSON.stringify(output), provider: 'openai', model: 'demo', attempts: [], fallbackUsed: false };
  },
};
