import type { Thought } from "../schemas/thoughts.ts";
import { EMOTION_GUIDE, findEmotionGuide, isUnsureEmotion, type EmotionGuideEntry } from "./emotion-guide.ts";

export interface EmotionCoords2D {
  valence: number;
  energy: number;
}

export interface RecentEntryLike {
  date?: string;
  createdAt?: string;
  emotions?: readonly string[];
  emotionCheckIns?: readonly {
    emotion: string;
    triggerTags?: readonly string[];
    confirmedAt?: string;
  }[];
}

export interface RecentEmotionalContext {
  emotions: string[];
  triggers: string[];
  label: string;
  source: "today" | "recent_days" | "none";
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

const LOW_ENERGY_TERMS = [
  "bajonazo",
  "bajón",
  "bajon",
  "baja energía",
  "baja energia",
  "cansancio",
  "cansado",
  "agotamiento",
  "agotado",
  "bloqueo",
  "bloqueado",
  "abrumado",
  "rendirme",
  "no puedo",
  "pesado",
];

const STOP_WORDS = new Set([
  "para",
  "cuando",
  "como",
  "pero",
  "esta",
  "este",
  "esto",
  "estoy",
  "siento",
  "tengo",
  "sobre",
  "entre",
  "todo",
  "nada",
  "algo",
  "unos",
  "unas",
  "solo",
  "muy",
  "mas",
  "más",
  "que",
  "con",
  "por",
  "del",
  "las",
  "los",
  "una",
  "uno",
]);

const COOLDOWN_MS = 30 * 60 * 1000;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

function tokenize(value: string): string[] {
  return normalize(value)
    .split(/[^a-z0-9ñ]+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

export function inferEmotionsFromText(text: string, limit = 3): EmotionGuideEntry[] {
  const norm = normalize(text);
  if (!norm) return [];

  const phraseHints: ReadonlyArray<{ keywords: readonly string[]; emotionKeys: readonly string[] }> = [
    { keywords: ["agotad", "cansad", "pesad", "sin energia", "bateria baja", "sueno", "exhaust"], emotionKeys: ["cansancio", "agotamiento"] },
    { keywords: ["cabeza a mil", "insomnio", "nervi", "sobrepens", "no puedo dormir", "pecho tenso", "preocup"], emotionKeys: ["ansiedad", "inquietud"] },
    { keywords: ["abrumad", "demasiad", "mucho encima", "saturad", "no doy abasto", "agobi"], emotionKeys: ["agobio", "estres"] },
    { keywords: ["bloquead", "no avanzo", "rabia", "impoten", "frustrad", "enoj"], emotionKeys: ["frustracion", "enojo"] },
    { keywords: ["comparo", "insuficiente", "dudo", "insegur"], emotionKeys: ["inseguridad"] },
    { keywords: ["triste", "bajon", "llorar", "solo", "vacio", "desanim"], emotionKeys: ["tristeza", "desanimo"] },
    { keywords: ["tranquil", "paz", "alivi", "calma", "liger"], emotionKeys: ["calma", "alivio"] },
  ];

  const scores = new Map<string, { entry: EmotionGuideEntry; score: number }>();
  const addScore = (entry: EmotionGuideEntry, amount: number) => {
    const existing = scores.get(entry.id);
    if (existing) existing.score += amount;
    else scores.set(entry.id, { entry, score: amount });
  };

  for (const hint of phraseHints) {
    if (!hint.keywords.some((kw) => norm.includes(kw))) continue;
    for (const key of hint.emotionKeys) {
      const entry = findEmotionGuide(key);
      if (entry) addScore(entry, 5);
    }
  }

  for (const entry of EMOTION_GUIDE) {
    if (isUnsureEmotion(entry.label)) continue;
    if (norm.includes(normalize(entry.label))) addScore(entry, 6);
    for (const alias of entry.aliases ?? []) {
      const na = normalize(alias);
      if (na.length >= 4 && norm.includes(na)) addScore(entry, 4);
    }
    for (const signal of [...entry.bodySignals, ...entry.explorerSignals]) {
      const ns = normalize(signal);
      if (ns.length >= 4 && norm.includes(ns)) addScore(entry, 2);
    }
  }

  return [...scores.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(0, limit))
    .map((item) => item.entry);
}

export function inferRecentEmotionalContext(
  recentEntries: readonly RecentEntryLike[],
  now: Date = new Date(),
): RecentEmotionalContext {
  const dayWeights = [3.0, 2.2, 1.6, 1.2, 0.9, 0.6];
  const dayStart = (date: Date) =>
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const todayMs = dayStart(now);
  const msPerDay = 24 * 60 * 60 * 1000;

  const emotionScores = new Map<string, { label: string; score: number }>();
  const triggerScores = new Map<string, { label: string; score: number }>();
  let hasToday = false;
  let hasRecent = false;

  const addScore = (
    map: Map<string, { label: string; score: number }>,
    raw: string,
    weight: number,
  ) => {
    const clean = raw.trim();
    if (!clean || isUnsureEmotion(clean)) return;
    const key = normalize(clean);
    if (!key) return;
    const existing = map.get(key);
    if (existing) {
      existing.score += weight;
    } else {
      map.set(key, { label: clean, score: weight });
    }
  };

  for (const entry of recentEntries) {
    const rawDate = entry.createdAt ?? (entry.date ? `${entry.date}T12:00:00Z` : "");
    const parsedMs = rawDate ? Date.parse(rawDate) : Number.NaN;
    if (!Number.isFinite(parsedMs)) continue;
    const daysAgo = Math.floor((todayMs - dayStart(new Date(parsedMs))) / msPerDay);
    if (daysAgo < 0 || daysAgo >= dayWeights.length) continue;

    const weight = dayWeights[daysAgo] ?? 0;
    const checkIns = entry.emotionCheckIns ?? [];

    if (checkIns.length > 0) {
      for (const checkIn of checkIns) {
        if (!checkIn.emotion || isUnsureEmotion(checkIn.emotion)) continue;
        addScore(emotionScores, checkIn.emotion, weight * 1.2);
        if (daysAgo === 0) hasToday = true;
        else hasRecent = true;
        for (const tag of checkIn.triggerTags ?? []) {
          addScore(triggerScores, tag, weight);
        }
      }
    } else {
      for (const rawEmotion of entry.emotions ?? []) {
        if (!rawEmotion || isUnsureEmotion(rawEmotion)) continue;
        const guide = findEmotionGuide(rawEmotion);
        addScore(emotionScores, guide?.label ?? rawEmotion, weight);
        if (daysAgo === 0) hasToday = true;
        else hasRecent = true;
      }
    }
  }

  const emotions = [...emotionScores.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.label);
  const triggers = [...triggerScores.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((item) => item.label);

  if (emotions.length === 0 && triggers.length === 0) {
    return { emotions: [], triggers: [], label: "", source: "none" };
  }

  if (hasToday) {
    return {
      emotions,
      triggers,
      label: "Por cómo te sentiste hoy",
      source: "today",
    };
  }

  return {
    emotions,
    triggers,
    label: hasRecent ? "Por cómo han ido estos últimos días" : "",
    source: hasRecent ? "recent_days" : "none",
  };
}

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
        if (matchedInTrigger) {
          reasons.push("Coincide con el momento que describes");
        } else {
          reasons.push("Habla de algo parecido a lo que escribiste");
        }
      }
    }

    if (input.lowEnergy) {
      const isLowEnergyMatch = LOW_ENERGY_TERMS.some((term) => haystack.includes(normalize(term)));
      if (isLowEnergyMatch) {
        score += 28;
        reasons.push("Pensado para días pesados o de baja energía");
      }
      if ((thought.helpfulCount ?? 0) > 0) {
        score += Math.min((thought.helpfulCount ?? 0) * 6, 18);
        if (reasons.length === 0) reasons.push("Te ha servido antes al releerlo");
      }
    }

    if (score === 0 && hasMomentSignal) continue;

    if (thought.helpfulCount && thought.helpfulCount > 0) {
      score += Math.min(thought.helpfulCount * 4, 16);
    }

    if (thought.pinned) {
      score += 4;
    }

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
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.thought.updatedAt.localeCompare(a.thought.updatedAt);
    })
    .slice(0, Math.max(0, limit));
}
