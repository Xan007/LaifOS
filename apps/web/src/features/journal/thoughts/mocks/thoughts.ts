import { useCallback, useState } from 'react';
import type { RecentEntryLike, Thought } from '@laifos/core';

export function getDemoRecentEntries(now: Date = new Date()): RecentEntryLike[] {
  const daysAgo = (days: number) => new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString();
  return [
    {
      createdAt: daysAgo(1),
      emotionCheckIns: [
        { emotion: 'Agobio', triggerTags: ['baja energía'], confirmedAt: daysAgo(1) },
      ],
    },
    {
      createdAt: daysAgo(2),
      emotionCheckIns: [
        { emotion: 'Cansancio', triggerTags: ['baja energía'], confirmedAt: daysAgo(2) },
      ],
    },
  ];
}

export const DEMO_THOUGHTS: Thought[] = [
  {
    id: 'demo-tho-1',
    title: 'No todo se mide por el ritmo de hoy',
    readWhen: 'Cuando siento que no avanzo',
    anchorQuote: 'Ir lento en un día pesado sigue siendo moverse.',
    body:
      'Cuando te da esa sensación de que todo el mundo va más rápido, recuerda que estás mirando una foto recortada de los demás contra tu día completo.\n\nHoy no tienes que resolver el mes. Solo cuidar lo que sí alcanza hoy y dejar el resto para cuando tengas más aire.',
    topics: ['ritmo', 'autoexigencia'],
    linkedEmotions: ['Frustración', 'Agobio'],
    linkedTriggers: ['procrastinación', 'baja energía'],
    tinyStep: 'Toma un vaso de agua y escribe solo 1 línea sobre lo que sí cerraste hoy.',
    pinned: true,
    helpfulCount: 3,
    lastHelpfulAt: '2026-12-10T18:20:00.000Z',
    postscripts: [
      {
        id: 'demo-ps-1',
        text: 'Volví a leer esto después de una semana pesada y me quitó presión al instante.',
        createdAt: '2026-12-18T21:00:00.000Z',
      },
    ],
    createdAt: '2026-11-14T10:30:00.000Z',
    updatedAt: '2026-12-18T21:00:00.000Z',
    deletedAt: null,
  },
  {
    id: 'demo-tho-2',
    title: 'Cerrar el ruido de la noche',
    readWhen: 'Cuando sobrepienso de noche',
    anchorQuote: 'Los problemas de las 2 a.m. casi siempre parecen más grandes de lo que son.',
    body:
      'De noche la cabeza inventa escenarios que de día ni siquiera tienen sentido. Si una idea vuelve una y otra vez, déjala escrita en una línea para no tener que cargarla mientras duermes.',
    topics: ['descanso', 'ruido mental'],
    linkedEmotions: ['Ansiedad', 'Inquietud'],
    linkedTriggers: ['insomnio'],
    tinyStep: 'Anota la idea que da vueltas en 1 frase y deja el teléfono boca abajo.',
    pinned: false,
    helpfulCount: 2,
    createdAt: '2026-11-28T23:15:00.000Z',
    updatedAt: '2026-12-05T22:40:00.000Z',
    deletedAt: null,
  },
  {
    id: 'demo-tho-3',
    title: 'Cada quien tiene su propio mapa',
    readWhen: 'Cuando me comparo con otros',
    anchorQuote: 'Comparar capítulos distintos solo roba calma.',
    body:
      'Lo que ves de otras personas es el resultado pulido, casi nunca los días en que dudaron o empezaron de cero. Vuelve a mirar tu propio proceso de hace seis meses.',
    topics: ['comparación', 'perspectiva'],
    linkedEmotions: ['Tristeza', 'Inseguridad'],
    linkedTriggers: ['redes sociales'],
    tinyStep: 'Cierra las redes 20 minutos y vuelve a algo pequeño que disfrutes.',
    pinned: false,
    helpfulCount: 1,
    createdAt: '2026-12-02T16:10:00.000Z',
    updatedAt: '2026-12-02T16:10:00.000Z',
    deletedAt: null,
  },
  {
    id: 'demo-tho-4',
    title: 'Días con la batería al mínimo',
    readWhen: 'Cuando quiero rendirme por cansancio',
    anchorQuote: 'Descansar no es rendirse, es recargar.',
    body:
      'Si hoy pesa hasta lo simple, baja el listón sin culpa. A veces el acto más inteligente del día es parar antes de quemarte del todo.',
    topics: ['descanso', 'límites'],
    linkedEmotions: ['Agotamiento', 'Cansancio'],
    linkedTriggers: ['bajonazo', 'baja energía'],
    tinyStep: 'Suelta una cosa no urgente de hoy y descansa 15 minutos sin pantallas.',
    pinned: false,
    helpfulCount: 4,
    createdAt: '2026-10-21T19:00:00.000Z',
    updatedAt: '2026-12-12T15:00:00.000Z',
    deletedAt: null,
  },
  {
    id: 'demo-tho-5',
    title: 'Recordar por qué puse ese límite',
    readWhen: 'Cuando dudo si exageré o quiero ceder por culpa',
    anchorQuote: 'El alivio corto de ceder siempre me sale más caro después.',
    body:
      'Escribo esto para no suavizar con el tiempo lo que pasó. Me costó decir que no, pero cuando no pongo el límite termino desgastándome por semanas.\n\nLo dejo a mano mientras lo termino de soltar. Cuando ya no me mueva el piso, lo borro y sigo adelante.',
    topics: ['límites', 'claridad'],
    rereadMode: 'untilReady',
    linkedEmotions: ['Culpa', 'Inseguridad'],
    linkedTriggers: ['ceder por culpa', 'poner límites'],
    tinyStep: 'Releer esto antes de responder ningún mensaje desde la culpa.',
    pinned: false,
    helpfulCount: 1,
    createdAt: '2026-12-19T20:00:00.000Z',
    updatedAt: '2026-12-20T09:15:00.000Z',
    deletedAt: null,
  },
];

export const SEED_PROMPTS = [
  'Cuando siento que no avanzo',
  'Cuando me comparo con otros',
  'Cuando sobrepienso de noche',
  'Cuando quiero rendirme',
] as const;

export function useDemoThoughts() {
  const [thoughts, setThoughts] = useState<Thought[]>(DEMO_THOUGHTS);

  const createThought = useCallback(
    (
      draft: Partial<
        Pick<
          Thought,
          'id' | 'title' | 'body' | 'topics' | 'readWhen' | 'linkedEmotions' | 'linkedTriggers' | 'tinyStep' | 'anchorQuote' | 'pinned' | 'rereadMode'
        >
      >,
    ) => {
      const now = new Date().toISOString();
      const created: Thought = {
        id: draft.id ?? `demo-tho-${Date.now()}`,
        title: draft.title ?? '',
        body: draft.body ?? '',
        topics: draft.topics ?? [],
        rereadMode: draft.rereadMode,
        pinned: draft.pinned ?? false,
        readWhen: draft.readWhen,
        linkedEmotions: draft.linkedEmotions,
        linkedTriggers: draft.linkedTriggers,
        tinyStep: draft.tinyStep,
        anchorQuote: draft.anchorQuote,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      setThoughts((prev) => [created, ...prev]);
      return created;
    },
    [],
  );

  const updateThought = useCallback((id: string, patch: Partial<Omit<Thought, 'id' | 'createdAt'>>) => {
    const now = new Date().toISOString();
    setThoughts((prev) => prev.map((item) => (item.id === id ? { ...item, ...patch, updatedAt: now } : item)));
  }, []);

  const deleteThought = useCallback((id: string) => {
    setThoughts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const markHelpful = useCallback((id: string) => {
    const now = new Date().toISOString();
    setThoughts((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              helpfulCount: (item.helpfulCount ?? 0) + 1,
              lastHelpfulAt: now,
              updatedAt: now,
            }
          : item,
      ),
    );
  }, []);

  const appendPostscript = useCallback((id: string, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const now = new Date().toISOString();
    setThoughts((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              postscripts: [...(item.postscripts ?? []), { id: `demo-ps-${Date.now()}`, text: clean, createdAt: now }],
              updatedAt: now,
            }
          : item,
      ),
    );
  }, []);

  return { thoughts, createThought, updateThought, deleteThought, markHelpful, appendPostscript };
}
