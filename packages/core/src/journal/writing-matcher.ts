import type { Thought } from "../schemas/thoughts.ts";
import { findEmotionGuide } from "./emotion-guide.ts";
import {
  LOW_ENERGY_TERMS,
  normalizeText as normalize,
  tokenizeText as tokenize,
} from "./writing-matcher-context.ts";

export {
  inferEmotionsFromText,
  inferRecentEmotionalContext,
  type RecentEntryLike,
  type RecentEmotionalContext,
} from "./writing-matcher-context.ts";

export interface EmotionCoords2D {
  valence: number;
  energy: number;
}

export interface WritingMatchInput {
  emotions?: readonly string[];
  triggers?: readonly string[];
  queryText?: string;
  lowEnergy?: boolean;
  coords?: EmotionCoords2D;
  excludeIds?: readonly string[];
  now?: Date;
  limit?: number;
}

export interface MatchedWriting {
  thought: Thought;
  score: number;
  reason: string;
}

const COOLDOWN_MS = 30 * 60 * 1000;

export function matchWritingsForMoment(
  input: WritingMatchInput,
  writings: readonly Thought[],
): MatchedWriting[] {
  const limit = input.limit ?? 3;
  const nowMs = (input.now ?? new Date()).getTime();
  const excluded = new Set(input.excludeIds ?? []);
  const normEmotions = (input.emotions ?? []).map(normalize).filter(Boolean);
  const normTriggers = (input.triggers ?? []).map(normalize).filter(Boolean);
  const queryTokens = input.queryText ? [...new Set(tokenize(input.queryText))] : [];
  const normQuery = input.queryText ? normalize(input.queryText) : "";
  const inputCoords = input.coords
    ? { x: input.coords.valence, y: input.coords.energy }
    : normEmotions.map((item) => findEmotionGuide(item)?.coords).find(Boolean);
  const hasMomentSignal =
    normEmotions.length > 0 ||
    normTriggers.length > 0 ||
    queryTokens.length > 0 ||
    !!input.lowEnergy ||
    !!inputCoords;

  const scored: MatchedWriting[] = [];

  for (const thought of writings) {
    if (thought.deletedAt !== null && thought.deletedAt !== undefined) continue;
    if (excluded.has(thought.id)) continue;

    let score = 0;
    const reasons: string[] = [];

    const linkedEmotions = (thought.linkedEmotions ?? []).map(normalize);
    const linkedTriggers = (thought.linkedTriggers ?? []).map(normalize);
    const topics = (thought.topics ?? []).map(normalize);
    const haystack = normalize(
      [thought.title, thought.readWhen ?? "", thought.anchorQuote ?? "", ...topics, ...linkedTriggers, ...linkedEmotions].join(" "),
    );
    const bodyNorm = normalize(thought.body.replace(/<[^>]+>/g, " "));

    const emotionHit = (thought.linkedEmotions ?? []).find((raw) => {
      const n = normalize(raw);
      return normEmotions.some((e) => e === n || e.includes(n) || n.includes(e));
    });
    if (emotionHit) {
      score += 45;
      reasons.push(`Lo dejaste para cuando sientes ${emotionHit.toLowerCase()}`);
    } else if (inputCoords && (thought.linkedEmotions?.length ?? 0) > 0) {
      let bestDist = Infinity;
      for (const raw of thought.linkedEmotions ?? []) {
        const coords = findEmotionGuide(raw)?.coords;
        if (!coords) continue;
        const dist = Math.hypot(coords.x - inputCoords.x, coords.y - inputCoords.y);
        if (dist < bestDist) bestDist = dist;
      }
      if (Number.isFinite(bestDist)) {
        const proximity = Math.max(0, 1 - bestDist / 1.8) * 32;
        if (proximity > 4) {
          score += proximity;
          reasons.push("Afín a cómo te sientes ahora");
        }
      }
    }

    const triggerHit = (thought.linkedTriggers ?? []).find((raw) => {
      const n = normalize(raw);
      return normTriggers.some((t) => t === n || t.includes(n) || n.includes(t));
    });
    if (triggerHit) {
      score += 38;
      reasons.push(`Enlazado a ${triggerHit.toLowerCase()}`);
    }

    if (queryTokens.length > 0) {
      let queryScore = 0;
      let matchedInTrigger = false;
      for (const token of queryTokens) {
        if (thought.readWhen && normalize(thought.readWhen).includes(token)) {
          queryScore += 16;
          matchedInTrigger = true;
        } else if (haystack.includes(token)) {
          queryScore += 11;
        } else if (bodyNorm.includes(token)) {
          queryScore += 5;
        }
      }
      if (normQuery.length >= 4 && thought.readWhen && normalize(thought.readWhen).includes(normQuery)) {
        queryScore += 20;
        matchedInTrigger = true;
      }
      if (queryScore > 0) {
        score += Math.min(queryScore, 50);
        reasons.push(
          matchedInTrigger
            ? "Coincide con el momento que describes"
            : "Habla de algo parecido a lo que escribiste",
        );
      }
    }

    if (input.lowEnergy) {
      if (LOW_ENERGY_TERMS.some((term) => haystack.includes(normalize(term)))) {
        score += 28;
        reasons.push("Pensado para días pesados o de baja energía");
      }
      if ((thought.helpfulCount ?? 0) > 0) {
        score += Math.min((thought.helpfulCount ?? 0) * 6, 18);
        if (reasons.length === 0) reasons.push("Te ha servido antes al releerlo");
      }
    }

    if (score === 0 && hasMomentSignal) continue;
    if (thought.helpfulCount && thought.helpfulCount > 0) score += Math.min(thought.helpfulCount * 4, 16);
    if (thought.pinned) score += 4;
    if (thought.lastHelpfulAt) {
      const lastMs = Date.parse(thought.lastHelpfulAt);
      if (Number.isFinite(lastMs) && nowMs - lastMs >= 0 && nowMs - lastMs < COOLDOWN_MS) {
        score -= 22;
      }
    }

    const reason =
      reasons[0] ??
      (thought.readWhen ? `Para leer cuando ${thought.readWhen.replace(/^cuando\s+/i, "")}` : "Escrito guardado para ti");
    scored.push({ thought, score, reason });
  }

  return scored
    .sort((a, b) => (b.score !== a.score ? b.score - a.score : b.thought.updatedAt.localeCompare(a.thought.updatedAt)))
    .slice(0, Math.max(0, limit));
}
