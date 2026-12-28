import { canonicalizeEmotionLabel } from '@laifos/core';
import { JournalEmotion, JournalEntry, SemanticMatch } from './types';
import { stripHtml } from './format';

const SEMANTIC_CLUSTERS: { trigger: string[]; concepts: string[]; label: string }[] = [
  {
    trigger: [
      'dormir',
      'sueño',
      'insomnio',
      'cama',
      'noche',
      'descansar',
      'descanso',
      'agotado',
      'cansancio',
      'fatiga',
    ],
    concepts: ['descanso', 'dormir', 'insomnio', 'noche', 'agotamiento', 'pausa', 'cansado'],
    label: 'descanso y energía baja',
  },
  {
    trigger: [
      'estrés',
      'estres',
      'nervios',
      'agobio',
      'pecho',
      'pánico',
      'panico',
      'respirar',
      'ansiedad',
      'urgente',
      'presion',
      'presión',
    ],
    concepts: ['ansiedad', 'pecho', 'respirar', 'estrés', 'mente', 'calma'],
    label: 'tensión y regulación',
  },
  {
    trigger: [
      'solo',
      'soledad',
      'vacío',
      'vacio',
      'tristeza',
      'triste',
      'gris',
      'ánimo',
      'animo',
      'apático',
      'apatico',
      'bajo',
    ],
    concepts: ['tristeza', 'soledad', 'apatía', 'energia', 'paciencia', 'triste'],
    label: 'estado de ánimo bajo',
  },
  {
    trigger: [
      'rabia',
      'bronca',
      'enojo',
      'enojado',
      'molesto',
      'pelea',
      'discusión',
      'discusion',
      'límite',
      'limite',
      'frustrado',
    ],
    concepts: ['enojo', 'frustración', 'límites', 'conversación', 'molestia', 'distancia'],
    label: 'límites y fricción interpersonal',
  },
  {
    trigger: [
      'calma',
      'paz',
      'tranquilo',
      'quieto',
      'silencio',
      'bien',
      'ligero',
      'luz',
      'mañana',
      'respiro',
    ],
    concepts: ['calma', 'silencio', 'luz', 'paz', 'bienestar', 'claridad', 'tranquilo', 'simple'],
    label: 'calma y claridad',
  },
  {
    trigger: ['lluvia', 'agua', 'frío', 'frio', 'ventana', 'casa', 'café', 'cafe', 'taza', 'hogar'],
    concepts: ['lluvia', 'casa', 'café', 'mañana', 'hogar', 'cocina'],
    label: 'ambiente y refugio cotidiano',
  },
  {
    trigger: ['trabajo', 'pendiente', 'orden', 'rutina', 'semana', 'lunes', 'lista', 'productivo'],
    concepts: ['trabajo', 'semana', 'orden', 'rutina', 'domingo'],
    label: 'ritmo semanal y pendientes',
  },
];

export function semanticSearchEntries(
  entries: JournalEntry[],
  emotions: JournalEmotion[],
  rawQuery: string,
): SemanticMatch[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return entries.map((entry) => ({ entry, reason: '' }));
  }

  const tokens = query.split(/\s+/).filter((t) => t.length >= 2);
  const emotionById = new Map(emotions.map((e) => [e.id, e.label.toLowerCase()]));
  const results: { entry: JournalEntry; score: number; reason: string }[] = [];

  for (const entry of entries) {
    const plain = `${entry.title} ${stripHtml(entry.contentHtml)}`.toLowerCase();
    const entryEmotionLabels = entry.emotions.map((id) => emotionById.get(id) ?? id).filter(Boolean);

    let score = 0;
    const reasons: string[] = [];

    if (plain.includes(query)) {
      score += 4;
      reasons.push(`Menciona "${query}"`);
    }

    for (const label of entryEmotionLabels) {
      if (tokens.some((t) => label.includes(t) || t.includes(label) || label === canonicalizeEmotionLabel(t).toLowerCase())) {
        score += 3;
        reasons.push(`Emoción ${label}`);
      }
    }

    for (const cluster of SEMANTIC_CLUSTERS) {
      const queryHitsCluster = cluster.trigger.some(
        (kw) => query.includes(kw) || tokens.some((t) => kw.startsWith(t) && t.length >= 3),
      );
      if (!queryHitsCluster) continue;

      const entryHitsCluster =
        cluster.concepts.some((c) => entry.concepts.includes(c) || plain.includes(c)) ||
        entry.emotions.some((id) => cluster.concepts.includes(id));

      if (entryHitsCluster) {
        score += 3;
        if (!reasons.some((r) => r.includes(cluster.label))) {
          reasons.push(`Afín a ${cluster.label}`);
        }
      }
    }

    for (const token of tokens) {
      if (token.length >= 3 && entry.concepts.some((c) => c.includes(token))) {
        score += 1;
        if (reasons.length === 0) {
          reasons.push(`Tema cercano a "${token}"`);
        }
      }
    }

    if (score > 0) {
      results.push({
        entry,
        score,
        reason: reasons[0] ?? 'Coincidencia conceptual',
      });
    }
  }

  return results.sort((a, b) => b.score - a.score).map(({ entry, reason }) => ({ entry, reason }));
}
