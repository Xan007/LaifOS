import { matchWritingsForMoment, type WritingMatchInput } from "../journal/writing-matcher.ts";
import type { Thought } from "../schemas/thoughts.ts";

export interface ThoughtCandidateSummary {
  id: string;
  title: string;
  readWhen?: string;
  linkedEmotions?: string[];
  linkedTriggers?: string[];
  anchorQuote?: string;
  tinyStep?: string;
}

export const THOUGHT_RESCUE_INSTRUCTION =
  "Si existe un escrito propio del usuario relevante para lo que está viviendo, prioriza recomendarle leer su propio escrito antes de dar consejos generales. Explica en 1 línea por qué encaja con este momento e incluye su thoughtId.";

export function buildThoughtCandidatesContext(
  writings: readonly Thought[],
  moment: WritingMatchInput,
  limit = 4,
): ThoughtCandidateSummary[] {
  const matched = matchWritingsForMoment({ ...moment, limit }, writings);
  const source =
    matched.length > 0
      ? matched.map((item) => item.thought)
      : writings
          .filter((item) => item.deletedAt === null || item.deletedAt === undefined)
          .slice()
          .sort((a, b) => {
            const diff = (b.helpfulCount ?? 0) - (a.helpfulCount ?? 0);
            if (diff !== 0) return diff;
            return b.updatedAt.localeCompare(a.updatedAt);
          })
          .slice(0, limit);

  return source.map((thought) => ({
    id: thought.id,
    title: thought.title || thought.readWhen || "Escrito sin título",
    ...(thought.readWhen ? { readWhen: thought.readWhen } : {}),
    ...(thought.linkedEmotions?.length ? { linkedEmotions: thought.linkedEmotions } : {}),
    ...(thought.linkedTriggers?.length ? { linkedTriggers: thought.linkedTriggers } : {}),
    ...(thought.anchorQuote ? { anchorQuote: thought.anchorQuote } : {}),
    ...(thought.tinyStep ? { tinyStep: thought.tinyStep } : {}),
  }));
}

export function formatThoughtCandidatesPreview(candidates: readonly ThoughtCandidateSummary[]): string {
  if (candidates.length === 0) return "";
  return candidates
    .map((item) => (item.readWhen ? `- ${item.title} (${item.readWhen})` : `- ${item.title}`))
    .join("\n");
}

export function suggestThoughtLinksPrompt(draft: {
  title?: string;
  body: string;
  availableEmotions: readonly string[];
}): string {
  const emotionsList = draft.availableEmotions.slice(0, 40).join(", ");
  return [
    "Lee este borrador personal de 'De mí para mí' y sugiere enlaces suaves sin reescribir las palabras del usuario.",
    `Emociones disponibles: ${emotionsList || "ninguna"}`,
    'Responde SOLO JSON válido: {"readWhen":"Cuando ...","linkedEmotions":["..."],"linkedTriggers":["..."],"tinyStep":"..."}',
    draft.title ? `Título: ${draft.title}` : "",
    `Texto:\n${draft.body.slice(0, 2000)}`,
  ]
    .filter(Boolean)
    .join("\n");
}
