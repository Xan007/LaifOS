import {
  buildThoughtCandidatesContext,
  THOUGHT_RESCUE_INSTRUCTION,
  suggestThoughtLinksPrompt,
  type AiChatRequest,
  type AiChatResponse,
  type Thought,
} from '@laifos/core';
import { getThoughtExcerpt, getThoughtHeadline, thoughtBodyToPlainText } from './thoughtContent';

export interface ThoughtSuggestionResult {
  readWhen?: string;
  linkedEmotions: string[];
  linkedTriggers: string[];
  tinyStep?: string;
}

export interface ThoughtRescueRecommendation {
  thought: Thought;
  reason: string;
}

export type ThoughtRunChat = (request: AiChatRequest) => Promise<AiChatResponse>;

function extractJsonObject(raw: string): Record<string, unknown> | null {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  const candidate = fenced?.[1]?.trim() ?? raw.trim();
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const parsed: unknown = JSON.parse(candidate.slice(start, end + 1));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function asStringArray(value: unknown, max: number): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, max);
}

export function buildThoughtSuggestPreview(draft: {
  title?: string;
  body: string;
  availableEmotions: readonly string[];
}): string {
  const plain = thoughtBodyToPlainText(draft.body);
  const emotions = draft.availableEmotions.slice(0, 12).join(', ');
  return [
    draft.title?.trim() ? `Título: ${draft.title.trim()}` : '',
    plain ? `Texto:\n${plain.slice(0, 1200)}` : 'Texto: (vacío)',
    emotions ? `Emociones disponibles: ${emotions}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
}

export async function requestThoughtSuggestions(params: {
  title?: string;
  body: string;
  availableEmotions: readonly string[];
  runChat: ThoughtRunChat;
  signal?: AbortSignal;
}): Promise<ThoughtSuggestionResult | null> {
  const plain = thoughtBodyToPlainText(params.body);
  if (!plain && !params.title?.trim()) return null;

  const prompt = suggestThoughtLinksPrompt({
    title: params.title?.trim(),
    body: plain || params.title?.trim() || '',
    availableEmotions: params.availableEmotions,
  });

  const response = await params.runChat({
    messages: [{ role: 'user', content: prompt }],
    signal: params.signal,
  });

  const parsed = extractJsonObject(response.content);
  if (!parsed) return null;

  const readWhen = typeof parsed.readWhen === 'string' && parsed.readWhen.trim()
    ? parsed.readWhen.trim()
    : undefined;
  const tinyStep = typeof parsed.tinyStep === 'string' && parsed.tinyStep.trim()
    ? parsed.tinyStep.trim()
    : undefined;

  return {
    readWhen,
    linkedEmotions: asStringArray(parsed.linkedEmotions, 3),
    linkedTriggers: asStringArray(parsed.linkedTriggers, 4),
    tinyStep,
  };
}

export function buildThoughtRescuePreview(
  thoughts: readonly Thought[],
  queryText: string,
): { preview: string; candidateIds: string[] } {
  const candidates = buildThoughtCandidatesContext(thoughts, { queryText, limit: 6 }, 6);
  const byId = new Map(thoughts.map((item) => [item.id, item]));
  const summaryLines = candidates.map((item) => {
    const full = byId.get(item.id);
    const excerpt = full ? getThoughtExcerpt(full, 120) : '';
    const title = full ? getThoughtHeadline(full) : item.title;
    return excerpt ? `- ${title}: ${excerpt}` : `- ${title}`;
  });
  const lines = [
    queryText.trim() ? `Lo que buscas o sientes: ${queryText.trim()}` : 'Momento: elegir el escrito más útil hoy',
    summaryLines.length > 0 ? `Escritos candidatos:\n${summaryLines.join('\n')}` : 'Sin escritos disponibles.',
  ];
  return {
    preview: lines.join('\n\n'),
    candidateIds: candidates.map((item) => item.id),
  };
}

export async function requestThoughtRescue(params: {
  thoughts: readonly Thought[];
  queryText: string;
  runChat: ThoughtRunChat;
  signal?: AbortSignal;
}): Promise<ThoughtRescueRecommendation[]> {
  const candidates = buildThoughtCandidatesContext(params.thoughts, { queryText: params.queryText, limit: 6 }, 6);
  if (candidates.length === 0) return [];

  const byId = new Map(params.thoughts.map((item) => [item.id, item]));
  const candidateList = candidates
    .map((item) => {
      const full = byId.get(item.id);
      const excerpt = full ? getThoughtExcerpt(full, 180) : '';
      return JSON.stringify({
        thoughtId: item.id,
        title: full ? getThoughtHeadline(full) : item.title,
        ...(excerpt ? { excerpt } : {}),
        ...(item.readWhen ? { readWhen: item.readWhen } : {}),
        ...(item.linkedEmotions?.length ? { linkedEmotions: item.linkedEmotions } : {}),
        ...(full?.topics?.length ? { topics: full.topics } : {}),
      });
    })
    .join('\n');

  const response = await params.runChat({
    systemPrompt: `${THOUGHT_RESCUE_INSTRUCTION} Responde SOLO JSON válido: {"recommendations":[{"thoughtId":"...","reason":"..."}]}`,
    messages: [
      {
        role: 'user',
        content: `Momento actual: ${params.queryText.trim() || 'Necesito un escrito mío que me ayude hoy.'}\n\nEscritos disponibles:\n${candidateList}`,
      },
    ],
    signal: params.signal,
  });

  const parsed = extractJsonObject(response.content);
  const rawList = parsed && Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
  const seen = new Set<string>();
  const recommendations: ThoughtRescueRecommendation[] = [];

  for (const entry of rawList) {
    if (!entry || typeof entry !== 'object') continue;
    const rec = entry as Record<string, unknown>;
    const id = typeof rec.thoughtId === 'string' ? rec.thoughtId.trim() : '';
    const reason = typeof rec.reason === 'string' ? rec.reason.trim() : '';
    const thought = byId.get(id);
    if (!thought || seen.has(id)) continue;
    seen.add(id);
    recommendations.push({
      thought,
      reason: reason || (thought.readWhen ? `Lo dejaste para ${thought.readWhen.toLowerCase()}.` : 'Puede acompañarte en este momento.'),
    });
    if (recommendations.length >= 2) break;
  }

  return recommendations;
}
