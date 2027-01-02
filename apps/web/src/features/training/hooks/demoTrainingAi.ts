import type { RoutineWithVariantsProposal } from '@laifos/core';
import type { TrainingAiContext, TrainingAiVariantsParams } from '../types';

function pickDemoExerciseIds(params: TrainingAiVariantsParams): string[] {
  const pool = params.exercises.filter((e) => !e.deletedAt && e.pattern !== 'mobility');
  const ids = pool.map((e) => e.id);
  if (ids.length >= 3) return ids;
  return ['ex-incline-pushup', 'ex-australian-row', 'ex-squat', 'ex-plank'];
}

async function generateDemoVariants(
  params: TrainingAiVariantsParams,
): Promise<RoutineWithVariantsProposal> {
  await new Promise<void>((resolve) => window.setTimeout(resolve, 320));
  params.abortSignal?.throwIfAborted();
  const ids = pickDemoExerciseIds(params);
  const a = ids[0] ?? 'ex-incline-pushup';
  const b = ids[1] ?? a;
  const c = ids[2] ?? b;
  const d = ids[3] ?? c;

  if (params.existingTemplate) {
    return {
      summary: `Armé dos variantes compatibles para "${params.existingTemplate.name}" pensadas para días con menos tiempo o sin equipo.`,
      baseName: params.existingTemplate.name,
      kind: params.existingTemplate.kind ?? 'strength',
      warmupSteps: [
        { title: 'Círculos de hombros y muñecas', durationSeconds: 45 },
        { title: 'Movilidad torácica y cadera', durationSeconds: 45 },
        { title: 'Activación suave de core', durationSeconds: 40 },
      ],
      variants: [
        {
          label: 'Express 15 min',
          notes: 'Bloque compacto en circuito sin sobrecargar.',
          executionStyle: 'circuit',
          exercises: [
            { exerciseId: a, targetSets: 2, targetRepsOrSec: 8, restSeconds: 60 },
            { exerciseId: b, targetSets: 2, targetRepsOrSec: 8, restSeconds: 60 },
            { exerciseId: d, targetSets: 2, targetRepsOrSec: 25, restSeconds: 45 },
          ],
        },
        {
          label: 'Solo suelo',
          notes: 'Sin barras ni accesorios, ritmo controlado.',
          executionStyle: 'sets',
          exercises: [
            { exerciseId: a, targetSets: 3, targetRepsOrSec: 8, restSeconds: 75 },
            { exerciseId: c, targetSets: 3, targetRepsOrSec: 10, restSeconds: 75 },
          ],
        },
      ],
    };
  }

  return {
    summary: 'Preparé una rutina principal con versiones para casa, universidad y días cortos de 15 minutos.',
    baseName: 'Calistenia flexible',
    kind: 'strength',
    warmupSteps: [
      { title: 'Movilidad de hombros y escápulas', durationSeconds: 45 },
      { title: 'Círculos de cadera y tobillos', durationSeconds: 45 },
      { title: 'Plancha de activación', durationSeconds: 30 },
    ],
    variants: [
      {
        label: 'Casa',
        notes: 'Sin equipamiento especial, foco en técnica limpia.',
        executionStyle: 'sets',
        exercises: [
          { exerciseId: a, targetSets: 3, targetRepsOrSec: 10, restSeconds: 75 },
          { exerciseId: b, targetSets: 3, targetRepsOrSec: 8, restSeconds: 90 },
          { exerciseId: c, targetSets: 3, targetRepsOrSec: 12, restSeconds: 75 },
        ],
      },
      {
        label: 'Universidad',
        notes: 'Aprovecha barra o paralelas disponibles en campus.',
        executionStyle: 'sets',
        exercises: [
          { exerciseId: b, targetSets: 3, targetRepsOrSec: 8, restSeconds: 90 },
          { exerciseId: a, targetSets: 3, targetRepsOrSec: 10, restSeconds: 75 },
          { exerciseId: d, targetSets: 2, targetRepsOrSec: 30, restSeconds: 60 },
        ],
      },
      {
        label: 'Express 15 min',
        notes: 'Dos vueltas fluidas para mantener el ritmo sin agotarte.',
        executionStyle: 'circuit',
        exercises: [
          { exerciseId: a, targetSets: 2, targetRepsOrSec: 8, restSeconds: 45 },
          { exerciseId: c, targetSets: 2, targetRepsOrSec: 10, restSeconds: 45 },
          { exerciseId: d, targetSets: 2, targetRepsOrSec: 25, restSeconds: 45 },
        ],
      },
    ],
  };
}

export const DEMO_TRAINING_AI: TrainingAiContext = {
  hasConfiguredModel: true,
  modelSummary: 'Simulación local',
  generateVariants: generateDemoVariants,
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
