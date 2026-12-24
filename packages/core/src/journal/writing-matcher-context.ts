import { EMOTION_GUIDE, findEmotionGuide, isUnsureEmotion, type EmotionGuideEntry } from "./emotion-guide.ts";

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

export const LOW_ENERGY_TERMS = [
  "bajonazo", "bajón", "bajon", "baja energía", "baja energia",
  "cansancio", "cansado", "agotamiento", "agotado", "bloqueo",
  "bloqueado", "abrumado", "rendirme", "no puedo", "pesado",
];

const STOP_WORDS = new Set([
  "para", "cuando", "como", "pero", "esta", "este", "esto", "estoy",
  "siento", "tengo", "sobre", "entre", "todo", "nada", "algo", "unos",
  "unas", "solo", "muy", "mas", "más", "que", "con", "por", "del",
  "las", "los", "una", "uno",
]);

export function normalizeText(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

export function tokenizeText(value: string): string[] {
  return normalizeText(value)
    .split(/[^a-z0-9ñ]+/)
    .filter((token) => token.length >= 3 && !STOP_WORDS.has(token));
}

export function inferEmotionsFromText(text: string, limit = 3): EmotionGuideEntry[] {
  const norm = normalizeText(text);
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
    if (norm.includes(normalizeText(entry.label))) addScore(entry, 6);
    for (const alias of entry.aliases ?? []) {
      const na = normalizeText(alias);
      if (na.length >= 4 && norm.includes(na)) addScore(entry, 4);
    }
    for (const signal of [...entry.bodySignals, ...entry.explorerSignals]) {
      const ns = normalizeText(signal);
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
    const key = normalizeText(clean);
    if (!key) return;
    const existing = map.get(key);
    if (existing) existing.score += weight;
    else map.set(key, { label: clean, score: weight });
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
        for (const tag of checkIn.triggerTags ?? []) addScore(triggerScores, tag, weight);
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

  const emotions = [...emotionScores.values()].sort((a, b) => b.score - a.score).slice(0, 3).map((item) => item.label);
  const triggers = [...triggerScores.values()].sort((a, b) => b.score - a.score).slice(0, 3).map((item) => item.label);

  if (emotions.length === 0 && triggers.length === 0) {
    return { emotions: [], triggers: [], label: "", source: "none" };
  }
  if (hasToday) {
    return { emotions, triggers, label: "Por cómo te sentiste hoy", source: "today" };
  }
  return {
    emotions,
    triggers,
    label: hasRecent ? "Por cómo han ido estos últimos días" : "",
    source: hasRecent ? "recent_days" : "none",
  };
}
