import type { Thought } from "../schemas/thoughts.ts";
import { findEmotionGuide, type EmotionGuideEntry } from "./emotion-guide.ts";
import {
  LOW_ENERGY_TERMS,
  normalizeText as normalize,
  stemSpanish,
  stemsMatch,
  stripHtmlForMatching,
  tokenizeText as tokenize,
} from "./writing-matcher-context.ts";

export {
  inferEmotionsFromText,
  inferRecentEmotionalContext,
  stemSpanish,
  stripHtmlForMatching,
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

interface TokenIndex {
  exact: Set<string>;
  stems: string[];
}

function buildTokenIndex(text: string): TokenIndex {
  const tokens = tokenize(text);
  const exact = new Set(tokens);
  const stems = [...new Set(tokens.map(stemSpanish))];
  return { exact, stems };
}

function matchIndex(index: TokenIndex, word: string, stem: string): "exact" | "stem" | null {
  if (index.exact.has(word)) return "exact";
  if (index.stems.some((candidate) => stemsMatch(candidate, stem))) return "stem";
  return null;
}

function containsPhrase(text: string, phrase: string): boolean {
  const words = (value: string) => value.replace(/[^a-z0-9]+/g, " ").trim();
  const target = words(phrase);
  return target.length >= 3 && (" " + words(text) + " ").includes(" " + target + " ");
}

function emotionKey(label: string): string {
  return findEmotionGuide(label)?.id ?? normalize(label);
}

function findNeighborEmotion(
  inputGuides: readonly EmotionGuideEntry[],
  linkedLabels: readonly string[],
): { inputLabel: string; linkedLabel: string } | null {
  if (!inputGuides.length || !linkedLabels.length) return null;
  let best: { inputLabel: string; linkedLabel: string; dist: number } | null = null;
  for (const inputGuide of inputGuides) {
    const similarId = emotionKey(inputGuide.similarTo.emotion);
    for (const linkedLabel of linkedLabels) {
      const linkedGuide = findEmotionGuide(linkedLabel);
      if (!linkedGuide) continue;
      if (linkedGuide.id === similarId || emotionKey(linkedGuide.similarTo.emotion) === inputGuide.id) {
        return { inputLabel: inputGuide.label, linkedLabel };
      }
      const dist = Math.hypot(
        linkedGuide.coords.x - inputGuide.coords.x,
        linkedGuide.coords.y - inputGuide.coords.y,
      );
      if (dist <= 0.45 && (!best || dist < best.dist)) {
        best = { inputLabel: inputGuide.label, linkedLabel, dist };
      }
    }
  }
  return best ? { inputLabel: best.inputLabel, linkedLabel: best.linkedLabel } : null;
}

export function matchWritingsForMoment(
  input: WritingMatchInput,
  writings: readonly Thought[],
): MatchedWriting[] {
  const limit = input.limit ?? 3;
  const nowMs = (input.now ?? new Date()).getTime();
  const excluded = new Set(input.excludeIds ?? []);

  const inputEmotionLabels = (input.emotions ?? []).map((item) => item.trim()).filter(Boolean);
  const emotionKeys = inputEmotionLabels.map(emotionKey).filter(Boolean);
  const inputGuides = inputEmotionLabels
    .map((label) => findEmotionGuide(label))
    .filter((guide): guide is EmotionGuideEntry => Boolean(guide));

  const triggers = (input.triggers ?? []).map(normalize).filter(Boolean);
  const normQuery = normalize(input.queryText ?? "");
  const rawQueryTokens = tokenize([input.queryText, ...triggers].join(" "));
  const queryTerms = new Map<string, string>();
  for (const token of rawQueryTokens) {
    const stem = stemSpanish(token);
    if (!queryTerms.has(stem)) queryTerms.set(stem, token);
  }
  const uniqueTerms = [...queryTerms.entries()].map(([stem, word]) => ({ word, stem }));
  const longQuery = uniqueTerms.length >= 12;
  if (!uniqueTerms.length && !emotionKeys.length && !input.coords && !input.lowEnergy && !triggers.length) return [];

  const candidates = writings.filter(
    (item) => !item.deletedAt && item.rereadMode !== "manual" && !excluded.has(item.id),
  );

  const frequency = new Map<string, number>();
  const indexed = candidates.map((thought) => {
    const topics = [...thought.topics, ...(thought.linkedTriggers ?? [])];
    const intentText = [thought.readWhen, ...topics].filter(Boolean).join(" ");
    const intent = buildTokenIndex(intentText);
    const title = buildTokenIndex(thought.title);
    const anchor = buildTokenIndex(thought.anchorQuote ?? "");
    const postscripts = buildTokenIndex((thought.postscripts ?? []).map((ps) => ps.text).join(" "));
    const body = uniqueTerms.length ? buildTokenIndex(stripHtmlForMatching(thought.body)) : { exact: new Set<string>(), stems: [] };
    const normReadWhen = normalize(thought.readWhen ?? "");
    const normTopics = topics.map(label => ({
      raw: label,
      norm: normalize(label),
      explicit: thought.linkedTriggers?.includes(label),
      words: tokenize(label).length,
    })).filter(item => item.norm).sort((a, b) => b.words - a.words || Number(b.explicit) - Number(a.explicit));

    for (const { word, stem } of uniqueTerms) {
      if (
        matchIndex(intent, word, stem) ||
        matchIndex(title, word, stem) ||
        matchIndex(anchor, word, stem) ||
        matchIndex(postscripts, word, stem) ||
        matchIndex(body, word, stem)
      ) {
        frequency.set(stem, (frequency.get(stem) ?? 0) + 1);
      }
    }
    return { thought, intent, title, anchor, postscripts, body, topics, normTopics, normReadWhen };
  });

  const scored: MatchedWriting[] = [];
  for (const { thought, intent, title, anchor, postscripts, body, topics, normTopics, normReadWhen } of indexed) {
    const linked = thought.linkedEmotions ?? [];
    const exactEmotion = linked.find((label) => emotionKeys.includes(emotionKey(label)));
    const neighborEmotion = !exactEmotion ? findNeighborEmotion(inputGuides, linked) : null;

    // 1. Direct trigger/situation phrase match (from structured triggers or queryText)
    const triggerHit = normTopics.find(({ norm }) =>
      triggers.some((t) => t === norm || (norm.length >= 4 && (containsPhrase(t, norm) || containsPhrase(norm, t)))) ||
      (norm.length >= 4 && containsPhrase(normQuery, norm)),
    );
    const readWhenPhraseHit =
      normReadWhen.length >= 5 && normQuery.length >= 5 &&
      (containsPhrase(normReadWhen, normQuery) || containsPhrase(normQuery, normReadWhen.replace(/^cuando\s+/, "")));

    // 2. Stemmed + exact IDF-weighted situational relevance across intent, title, anchor, postscripts & body
    const keywords: string[] = [];
    let relevance = 0;
    let highSignalHits = 0;
    let postscriptHits = 0;

    for (const { word, stem } of uniqueTerms) {
      let weight = 0;
      const inIntent = matchIndex(intent, word, stem);
      const inTitle = !inIntent ? matchIndex(title, word, stem) : null;
      const inAnchor = !inIntent && !inTitle ? matchIndex(anchor, word, stem) : null;
      const inPostscript = !inIntent && !inTitle && !inAnchor ? matchIndex(postscripts, word, stem) : null;
      const inBody = !inIntent && !inTitle && !inAnchor && !inPostscript ? matchIndex(body, word, stem) : null;

      if (inIntent) {
        weight = inIntent === "exact" ? 48 : 40;
        highSignalHits += 1;
      } else if (inTitle) {
        weight = inTitle === "exact" ? 34 : 28;
        highSignalHits += 1;
      } else if (inAnchor) {
        weight = inAnchor === "exact" ? 26 : 22;
        highSignalHits += 1;
      } else if (inPostscript) {
        weight = inPostscript === "exact" ? 22 : 18;
        highSignalHits += 1;
        postscriptHits += 1;
      } else if (inBody) {
        weight = inBody === "exact" ? 16 : 13;
      }

      if (!weight) continue;
      // Smoothed IDF keeps small libraries effective while still favoring specific problem terms.
      const rarity = Math.log((candidates.length + 1) / ((frequency.get(stem) ?? 0) + 1));
      relevance += weight * (1 + Math.min(1, rarity));
      keywords.push(word);
    }

    const reasons: string[] = [];
    let score = 0;
    let hasSituationalMatch = false;

    if (triggerHit) {
      hasSituationalMatch = true;
      // A specific situation should outrank a broad topic even with past positive feedback.
      const fullPhrase = triggerHit.words > 1 &&
        (containsPhrase(normQuery, triggerHit.norm) || triggers.some(t => containsPhrase(t, triggerHit.norm)));
      score += (fullPhrase ? 90 : triggerHit.explicit ? 58 : 45) + Math.min(25, relevance * 0.4);
      reasons.push(`Coincide con «${triggerHit.raw}»`);
    } else if (readWhenPhraseHit) {
      hasSituationalMatch = true;
      score += 64 + Math.min(24, relevance * 0.4);
      reasons.push("Encaja con el momento que describes");
    } else {
      const passesQualityGate = longQuery
        ? highSignalHits > 0 || keywords.length >= 2 || relevance >= 34
        : highSignalHits > 0 || keywords.length >= 2 || relevance >= 24 || uniqueTerms.length === 1 || Boolean(exactEmotion);
      if (keywords.length > 0 && passesQualityGate) {
        hasSituationalMatch = true;
        score += Math.min(88, relevance);
        if (postscriptHits > 0 && postscriptHits === highSignalHits && keywords.length <= 2) {
          reasons.push(`En una posdata mencionaste «${keywords.slice(0, 2).join(", ")}»`);
        } else {
          reasons.push(`Coincide con «${keywords.slice(0, 3).join(", ")}»`);
        }
      }
    }

    let hasEmotionalMatch = false;
    if (exactEmotion) {
      hasEmotionalMatch = true;
      score += 38;
      reasons.push(`Para cuando sientes ${exactEmotion.toLowerCase()}`);
    } else if (neighborEmotion) {
      hasEmotionalMatch = true;
      score += 18;
      reasons.push(
        `Afín a ${neighborEmotion.inputLabel.toLowerCase()} (guardado para ${neighborEmotion.linkedLabel.toLowerCase()})`,
      );
    } else if (input.coords && !emotionKeys.length && !uniqueTerms.length) {
      const { valence, energy } = input.coords;
      const nearby = linked.some((label) => {
        const point = findEmotionGuide(label)?.coords;
        return point && Math.hypot(point.x - valence, point.y - energy) <= 0.55;
      });
      if (nearby) {
        hasEmotionalMatch = true;
        score += 18;
        reasons.push("Afín a cómo te sientes ahora");
      }
    }

    if (input.lowEnergy) {
      const context = normalize([thought.title, thought.readWhen, ...topics, ...linked].join(" "));
      if (LOW_ENERGY_TERMS.some((term) => containsPhrase(context, normalize(term)))) {
        score += 35;
        reasons.push("Pensado para días de poca energía");
      }
    }

    if (hasSituationalMatch && hasEmotionalMatch) {
      score += 12;
    }

    if (!score) continue;
    score += Math.min(8, (thought.helpfulCount ?? 0) * 2) + (thought.pinned ? 3 : 0);

    const elapsed = nowMs - Date.parse(thought.lastHelpfulAt ?? "");
    if (elapsed >= 0 && elapsed < COOLDOWN_MS) {
      score = Math.max(1, score - 22);
    }

    scored.push({
      thought,
      score,
      reason: reasons.slice(0, 2).join(". "),
    });
  }

  return scored
    .sort((a, b) => b.score - a.score || b.thought.updatedAt.localeCompare(a.thought.updatedAt))
    .slice(0, Math.max(0, limit));
}
