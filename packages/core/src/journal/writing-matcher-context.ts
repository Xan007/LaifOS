import { serializeJournalHtml } from "./journal-html.ts";
import { hasPrivatePrefix } from "./journal-text.ts";
import { serializeTiptapDoc } from "./tiptap-serialize.ts";
import { EMOTION_GUIDE, findEmotionGuide, isUnsureEmotion, type EmotionGuideEntry } from "./emotion-guide.ts";

export interface RecentEntryLike {
  date?: string;
  title?: string;
  contentHtml?: string;
  content?: { doc: Readonly<Record<string, unknown>>; plainText: string };
  plainText?: string;
  aiSummary?: string;
  daySummary?: string;
  concepts?: readonly string[];
  createdAt?: string;
  emotions?: readonly string[];
  emotionCheckIns?: readonly {
    emotion: string;
    triggerTags?: readonly string[];
    triggerNote?: string;
    note?: string;
    confirmedAt?: string;
  }[];
}

export interface RecentEmotionalContext {
  emotions: string[];
  triggers: string[];
  queryText: string;
  label: string;
  source: "today" | "recent_days" | "none";
}

export const LOW_ENERGY_TERMS = [
  "bajonazo", "bajón", "bajon", "baja energía", "baja energia",
  "cansancio", "cansado", "cansada", "agotamiento", "agotado", "agotada",
  "bloqueo", "bloqueado", "bloqueada", "abrumado", "abrumada",
  "rendirme", "no puedo", "pesado", "pesada", "batería baja", "bateria baja",
];

const SHORT_DOMAIN_WORDS = new Set(["ex", "fe"]);

const STOP_WORDS = new Set([
  "para", "cuando", "como", "pero", "sino", "aunque", "esta", "este", "esto", "estos", "estas",
  "esos", "esas", "estoy", "estar", "estaba", "estuve", "siento", "sentir", "tengo", "tener",
  "tuve", "hice", "hacer", "hecho", "sigo", "creo", "parece", "sobre", "entre", "desde", "hasta",
  "hacia", "todo", "toda", "todos", "todas", "nada", "algo", "alguien", "unos", "unas", "cada",
  "otro", "otra", "otros", "otras", "solo", "sola", "muy", "mas", "más", "que", "con", "por",
  "del", "hoy", "ayer", "manana", "dia", "dias", "semana", "mes", "ano", "ser", "fue", "era",
  "son", "vez", "veces", "quiero", "quiere", "necesito", "puedo", "puede", "pueden", "porque",
  "pasa", "paso", "pasando", "ahora", "luego", "antes", "despues", "todavia", "aun", "siempre",
  "nunca", "tambien", "tampoco", "casi", "mis", "tus", "sus", "sin", "aqui", "alla", "donde",
  "quien", "cual", "bien", "mal", "mejor", "peor", "mucho", "mucha", "muchos", "muchas", "poco",
  "poca", "pocos", "pocas", "cosa", "cosas", "parte", "forma", "tiempo", "momento", "gran",
  "grande", "las", "los", "una", "uno", "ellos", "ellas", "nosotros", "ustedes", "habia", "hubo",
  "dijo", "decir", "digo", "ver", "veo", "dar", "doy", "voy", "vas", "van", "me", "te", "se", "le",
]);

const REFLEXIVE_RE = /(arnos|ernos|irnos|arme|erme|irme|arse|erse|irse|arte|erte|irte)$/;
const DERIVATIONAL_RE =
  /(amientos|imientos|amiento|imiento|aciones|iciones|acion|icion|siones|sion|idades|idad|edades|edad|ancias|ancia|ancios|ancio|encias|encia|ientos|iento|ientes|iente|mente|ables|able|ibles|ible|osos|osas|oso|osa|ivos|ivas|ivo|iva)$/;
const VERBAL_RE =
  /(iendo|yendo|ando|ieron|aron|aban|aste|iste|amos|emos|imos|ados|adas|idos|idas|ado|ada|ido|ida|ian|aba|ar|er|ir)$/;

export function normalizeText(value: string): string {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();
}

export function stemSpanish(normalizedToken: string): string {
  if (normalizedToken.length <= 4) return normalizedToken;
  let stem = normalizedToken;

  const refMatch = REFLEXIVE_RE.exec(stem);
  if (refMatch && stem.length - refMatch[0].length >= 4) {
    stem = stem.slice(0, -refMatch[0].length);
    return stem;
  }

  const derivMatch = DERIVATIONAL_RE.exec(stem);
  if (derivMatch && stem.length - derivMatch[0].length >= 4) {
    stem = stem.slice(0, -derivMatch[0].length);
    return stem;
  }

  const verbMatch = VERBAL_RE.exec(stem);
  if (verbMatch && stem.length - verbMatch[0].length >= 4) {
    stem = stem.slice(0, -verbMatch[0].length);
    return stem;
  }

  if (stem.endsWith("ces") && stem.length >= 5) {
    return `${stem.slice(0, -3)}z`;
  }
  if (stem.endsWith("es") && stem.length >= 5 && !/[aeiou]$/.test(stem.slice(0, -2))) {
    const trimmed = stem.slice(0, -2);
    if (trimmed.length >= 3) return trimmed;
  }
  if (stem.endsWith("s") && stem.length >= 5) {
    stem = stem.slice(0, -1);
  }
  if (/[oaei]$/.test(stem) && stem.length >= 5) {
    stem = stem.slice(0, -1);
  }
  return stem;
}

export function stemsMatch(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 5 && b.length >= 5 && Math.abs(a.length - b.length) <= 2) {
    return a.startsWith(b) || b.startsWith(a);
  }
  return false;
}

export function tokenizeText(value: string): string[] {
  return normalizeText(value)
    .split(/[^a-z0-9ñ]+/)
    .filter((token) => (token.length >= 3 || SHORT_DOMAIN_WORDS.has(token)) && !STOP_WORDS.has(token));
}

export function stripHtmlForMatching(html: string): string {
  const visible = html.replace(/<div[^>]*data-private-block[^>]*>[\s\S]*?<\/div>/gi, " ");
  return serializeJournalHtml(visible, true).replace(/\s+/g, " ").trim();
}

export function inferEmotionsFromText(text: string, limit = 3): EmotionGuideEntry[] {
  const norm = normalizeText(text)
    .replace(/\b(?:ya )?no (?:estoy|siento|tengo|me siento) (?:tan |mas )?[a-z]+/g, " ")
    .replace(/[^a-z0-9]+/g, " ").trim();
  if (!norm) return [];

  const phraseHints: ReadonlyArray<{ keywords: readonly string[]; emotionKeys: readonly string[] }> = [
    { keywords: ["agotad", "cansad", "pesad", "sin energia", "bateria baja", "sueno", "exhaust"], emotionKeys: ["cansancio", "agotamiento"] },
    { keywords: ["cabeza a mil", "insomnio", "nervi", "sobrepens", "no puedo dormir", "pecho tenso", "preocup"], emotionKeys: ["ansiedad", "inquietud"] },
    { keywords: ["abrumad", "demasiad", "mucho encima", "saturad", "no doy abasto", "agobi"], emotionKeys: ["agobio", "estres"] },
    { keywords: ["bloquead", "no avanzo", "rabia", "impoten", "frustrad", "enoj"], emotionKeys: ["frustracion", "enojo"] },
    { keywords: ["comparo", "insuficiente", "dudo", "insegur"], emotionKeys: ["inseguridad"] },
    { keywords: ["culpa", "culpabl", "me siento mal por decir que no"], emotionKeys: ["culpa"] },
    { keywords: ["triste", "bajon", "llorar", "me siento solo", "me siento sola", "vacio", "desanim"], emotionKeys: ["tristeza", "desanimo"] },
    { keywords: ["tranquil", "paz", "alivi", "calma", "liger"], emotionKeys: ["calma", "alivio"] },
  ];

  const scores = new Map<string, { entry: EmotionGuideEntry; score: number }>();
  const addScore = (entry: EmotionGuideEntry, amount: number) => {
    const existing = scores.get(entry.id);
    if (existing) existing.score += amount;
    else scores.set(entry.id, { entry, score: amount });
  };

  for (const hint of phraseHints) {
    if (!hint.keywords.some((kw) => (" " + norm).includes(" " + kw))) continue;
    for (const key of hint.emotionKeys) {
      const entry = findEmotionGuide(key);
      if (entry) addScore(entry, 5);
    }
  }

  for (const entry of EMOTION_GUIDE) {
    if (isUnsureEmotion(entry.label)) continue;
    if ((" " + norm + " ").includes(" " + normalizeText(entry.label) + " ")) addScore(entry, 6);
    for (const alias of entry.aliases ?? []) {
      const na = normalizeText(alias);
      if (na.length >= 4 && (" " + norm + " ").includes(" " + na + " ")) addScore(entry, 4);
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

function extractEntryText(entry: RecentEntryLike): string {
  const notes = (entry.emotionCheckIns ?? [])
    .flatMap((item) => [item.triggerNote, item.note])
    .filter((value): value is string => Boolean(value?.trim()));
  const doc = entry.content?.doc;
  const html = entry.contentHtml ?? (typeof doc?.html === "string" ? doc.html : undefined);
  const plain = entry.plainText ?? entry.content?.plainText ?? "";
  // Never fall back to unfiltered text when a structured entry contains only private blocks.
  const body = Array.isArray(doc?.content) ? serializeTiptapDoc(doc)
    : html !== undefined ? stripHtmlForMatching(html)
    : hasPrivatePrefix(plain) ? "" : plain.trim();
  const parts = [
    entry.title?.trim(),
    entry.aiSummary?.trim() || entry.daySummary?.trim(),
    ...notes,
    body.slice(0, 320),
  ].filter(Boolean);
  return parts.join(" ").trim();
}

export function inferRecentEmotionalContext(
  recentEntries: readonly RecentEntryLike[],
  now: Date = new Date(),
): RecentEmotionalContext {
  const dayWeights = [3.0, 2.2, 1.6, 1.2, 0.9, 0.6];
  const dayStart = (date: Date) =>
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  const todayMs = dayStart(now);
  const msPerDay = 24 * 60 * 60 * 1000;

  const emotionScores = new Map<string, { label: string; score: number }>();
  const triggerScores = new Map<string, { label: string; score: number }>();
  const textFragments: string[] = [];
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

  let closest = Infinity;
  for (const entry of recentEntries) {
    const rawDate = entry.date ? entry.date + "T12:00:00" : entry.createdAt;
    const parsedMs = rawDate ? Date.parse(rawDate) : Number.NaN;
    if (!Number.isFinite(parsedMs)) continue;
    const daysAgo = Math.floor((todayMs - dayStart(new Date(parsedMs))) / msPerDay);
    if (daysAgo < 0 || daysAgo >= dayWeights.length) continue;

    if (daysAgo > closest) continue;
    const tags = [...(entry.concepts ?? []), ...(entry.emotionCheckIns ?? []).flatMap((item) => item.triggerTags ?? [])];
    const labels = [...(entry.emotions ?? []), ...(entry.emotionCheckIns ?? []).map((item) => item.emotion)];
    const entryText = extractEntryText(entry);
    const hasMeaningfulText = tokenizeText(entryText).length > 0;
    const hasStructuredSignal = [...tags, ...labels].some((value) => value.trim() && !isUnsureEmotion(value));
    if (!hasStructuredSignal && !hasMeaningfulText) continue;

    if (daysAgo < closest) {
      emotionScores.clear();
      triggerScores.clear();
      textFragments.length = 0;
      closest = daysAgo;
    }
    if (daysAgo === 0) hasToday = true;
    else hasRecent = true;
    const weight = dayWeights[daysAgo] ?? 0;
    for (const tag of tags) addScore(triggerScores, tag, weight);
    for (const label of new Set(labels)) {
      addScore(emotionScores, findEmotionGuide(label)?.label ?? label, weight);
    }
    if (hasMeaningfulText) textFragments.push(entryText);
  }

  const queryText = textFragments.join(" ").slice(0, 480).trim();
  if (emotionScores.size === 0 && queryText) {
    for (const inferred of inferEmotionsFromText(queryText, 2)) {
      addScore(emotionScores, inferred.label, 1);
    }
  }

  const emotions = [...emotionScores.values()].sort((a, b) => b.score - a.score).slice(0, 3).map((item) => item.label);
  const triggers = [...triggerScores.values()].sort((a, b) => b.score - a.score).slice(0, 3).map((item) => item.label);

  if (emotions.length === 0 && triggers.length === 0 && !queryText) {
    return { emotions: [], triggers: [], queryText: "", label: "", source: "none" };
  }
  if (hasToday) {
    return { emotions, triggers, queryText, label: "Por cómo te sentiste hoy", source: "today" };
  }
  return {
    emotions,
    triggers,
    queryText,
    label: hasRecent ? "Por cómo han ido estos últimos días" : "",
    source: hasRecent ? "recent_days" : "none",
  };
}
