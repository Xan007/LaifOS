import type { EmotionCatalogItem, JournalTemplate } from '@laifos/core';

export function buildDefaultTemplates(nowIso: string): JournalTemplate[] {
  return [
    {
      id: 'tpl-daily',
      name: 'Diario del día',
      prompts: [
        '¿Cómo estuvo mi energía hoy?',
        '¿Qué momento pequeño valió la pena notar?',
        '¿Qué quiero soltar antes de dormir?',
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'tpl-anxiety',
      name: 'Episodio de ansiedad',
      prompts: [
        '¿Qué siento en el cuerpo ahora mismo?',
        '¿Qué pensamiento está ocupando más espacio?',
        '¿Qué paso pequeño y realista me ayudaría a bajar un cambio?',
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    {
      id: 'tpl-short',
      name: 'Reflexión corta',
      prompts: [
        'Si solo pudiera resumir este rato en dos líneas, ¿qué diría?',
        '¿Qué necesito recordar mañana?',
      ],
      createdAt: nowIso,
      updatedAt: nowIso,
    },
  ];
}

export function buildDefaultEmotions(nowIso: string): EmotionCatalogItem[] {
  const labels = ['Tranquilo', 'Cansado', 'Triste', 'Ansioso', 'Enojo', 'Neutral', 'Feliz'];
  return labels.map((label, idx) => ({
    id: `emo-${idx + 1}`,
    label,
    createdAt: nowIso,
  }));
}
