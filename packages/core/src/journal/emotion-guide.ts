import { EMOTION_CATALOG } from "./emotion-catalog.ts";
import { emotionScience, type EmotionScience } from "../diario/emotionScience.ts";
import type { JournalEntry } from "../schemas/journal.ts";

export type EmotionCadence = "slow" | "steady" | "tight" | "open";

export type EmotionVisualKind =
  | "heavy"
  | "tight"
  | "sharp"
  | "distant"
  | "tangled"
  | "open"
  | "steady";

export interface EmotionCoords {
  /** -1 = Pesa, +1 = Calma */
  readonly x: number;
  /** -1 = Pesado / quieto, +1 = Tenso / activo */
  readonly y: number;
}

export interface EmotionMotionProfile {
  readonly hue: number;
  readonly cadence: EmotionCadence;
}

export interface EmotionSimilarity {
  readonly emotion: string;
  readonly difference: string;
}

export interface EmotionCatalogEntry {
  readonly id: string;
  readonly label: string;
  readonly aliases?: readonly string[];
  /** Ultra-brief everyday phrase (4–7 words max). */
  readonly description: string;
  /** Visual animation archetype used by `EmotionVisual`. */
  readonly visualKind: EmotionVisualKind;
  /** Normalized coordinates (-1..1) inside the 2D sensory field. */
  readonly coords: EmotionCoords;
  /** 3 concise observable signals (1–2 words each). */
  readonly bodySignals: readonly string[];
  readonly similarTo: EmotionSimilarity;
  readonly motionProfile: EmotionMotionProfile;
  readonly explorerSignals: readonly string[];
}

function additional(id:string,label:string,description:string,neighbor:string,x:number,y:number,hue:number):EmotionCatalogEntry {
  const guide=emotionScience(id);
  return {id,label,description,similarTo:{emotion:neighbor,difference:guide.howToDistinguish},
    coords:{x,y},motionProfile:{hue,cadence:"steady"},visualKind:x>0.3?"open":"steady",
    bodySignals:guide.bodySignals,explorerSignals:[]};
}

export type EmotionGuideEntry = EmotionCatalogEntry & EmotionScience & {legacySignals:readonly string[]};
export const EMOTION_GUIDE: readonly EmotionGuideEntry[] = [
  ...EMOTION_CATALOG,
  additional("gratitud","Gratitud","Aprecio lo que recibí","Alegría",0.72,0.26,87),
  additional("duda","Duda","No sé qué elegir","Confusión",-0.12,0.34,275),
  additional("aceptacion","Aceptación","Puedo reconocer lo que pasó","Calma",0.42,-0.46,178),
  additional("determinacion","Determinación","Ya decidí qué hacer","Esperanza",0.44,0.8,46),
  additional("satisfaccion","Satisfacción","Me gusta cómo quedó","Alegría",0.89,0.26,88),
  additional("prudencia","Prudencia","Prefiero comprobarlo antes de actuar","Miedo",0.2,0.18,216),
].map(item=>({...item,legacySignals:item.bodySignals,...emotionScience(item.id)}));

export interface PersonalEmotionMemory {
  readonly entryId: string;
  readonly text: string;
  readonly signals: readonly string[];
  readonly note?: string;
  readonly confirmedAt: string;
}

export const EXPLORER_BODY_SIGNALS = [
  "Pesadez",
  "Pecho tenso",
  "Mente rápida",
  "Aislarme",
  "Tensión",
  "Vacío",
  "Liviano",
  "Inquieto",
] as const;

export const UNIVERSAL_EMOTION_SIGNALS = [
  "Pesadez",
  "Tensión",
  "Mente rápida",
  "Sin ruido",
  "Liviano",
  "Aislarme",
] as const;

export const DEFAULT_MOTION_PROFILE: EmotionMotionProfile = {
  hue: 255,
  cadence: "steady",
};

function normalizeKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const GUIDE_LOOKUP = new Map<string, EmotionGuideEntry>();
for (const entry of EMOTION_GUIDE) {
  GUIDE_LOOKUP.set(normalizeKey(entry.id), entry);
  GUIDE_LOOKUP.set(normalizeKey(entry.label), entry);
  for (const alias of entry.aliases ?? []) {
    GUIDE_LOOKUP.set(normalizeKey(alias), entry);
  }
}

export function isUnsureEmotion(labelOrId: string): boolean {
  const key = normalizeKey(labelOrId);
  return key === "unsure" || key === "aun no lo se" || key === "no se";
}

export function findEmotionGuide(labelOrId: string): EmotionGuideEntry | undefined {
  return GUIDE_LOOKUP.get(normalizeKey(labelOrId));
}

export function getEmotionMotionProfile(labelOrId: string): EmotionMotionProfile {
  return findEmotionGuide(labelOrId)?.motionProfile ?? DEFAULT_MOTION_PROFILE;
}

export function getEmotionVisualKind(labelOrId: string): EmotionVisualKind {
  return findEmotionGuide(labelOrId)?.visualKind ?? "steady";
}

export function getEmotionSignals(labelOrId: string): readonly string[] {
  return findEmotionGuide(labelOrId)?.legacySignals ?? UNIVERSAL_EMOTION_SIGNALS;
}

/**
 * Finds the nearest emotion inside the normalized 2D sensory field.
 * `x`: -1 (Pesa) .. +1 (Calma), `y`: -1 (Pesado / quieto) .. +1 (Tenso / activo).
 */
export function findClosestEmotionByCoords(x: number, y: number): EmotionGuideEntry {
  const cx = Math.min(1, Math.max(-1, x));
  const cy = Math.min(1, Math.max(-1, y));

  let best = EMOTION_GUIDE[0];
  let bestDist = Infinity;

  for (const entry of EMOTION_GUIDE) {
    const dx = entry.coords.x - cx;
    const dy = entry.coords.y - cy;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = entry;
    }
  }

  return best;
}

/**
 * Ranks 3–4 emotions matching the physical signals selected by the user.
 */
export function suggestEmotionsFromSignals(
  selectedSignals: readonly string[],
  limit = 4,
): EmotionGuideEntry[] {
  const normalizedSelected = selectedSignals.map(normalizeKey).filter(Boolean);
  if (normalizedSelected.length === 0) return [];

  const scored = EMOTION_GUIDE.map((entry, index) => {
    const explorerKeys = entry.explorerSignals.map(normalizeKey);
    const bodyKeys = entry.legacySignals.map(normalizeKey);
    let score = 0;

    for (const signal of normalizedSelected) {
      if (explorerKeys.includes(signal)) score += 3;
      else if (bodyKeys.some((item) => item === signal)) score += 2;
      else if (
        bodyKeys.some((item) => item.includes(signal) || signal.includes(item)) ||
        explorerKeys.some((item) => item.includes(signal) || signal.includes(item))
      ) {
        score += 1;
      }
    }

    return { entry, score, index };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index);

  return scored.slice(0, Math.max(1, Math.min(limit, 4))).map((item) => item.entry);
}

/**
 * Extracts up to 2 unique prior check-in justifications written or selected by the user
 * for the same emotion inside their local decrypted vault.
 */
export function getPersonalEmotionHistory(
  entries: readonly Pick<JournalEntry, "id" | "createdAt" | "emotionCheckIns">[],
  emotionLabel: string,
  options: { readonly excludeEntryId?: string; readonly limit?: number } = {},
): PersonalEmotionMemory[] {
  const targetGuide = findEmotionGuide(emotionLabel);
  const targetId = targetGuide?.id ?? normalizeKey(emotionLabel);
  const limit = options.limit ?? 2;
  const seenText = new Set<string>();
  const matches: PersonalEmotionMemory[] = [];

  const ordered = [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  for (const entry of ordered) {
    if (options.excludeEntryId && entry.id === options.excludeEntryId) continue;
    const checkIns = entry.emotionCheckIns ?? [];
    for (const checkIn of checkIns) {
      const candidateId = findEmotionGuide(checkIn.emotion)?.id ?? normalizeKey(checkIn.emotion);
      if (candidateId !== targetId) continue;

      const note = checkIn.note?.trim();
      const text = note || checkIn.signals.map((s) => s.trim()).filter(Boolean).join(", ");
      const dedupeKey = normalizeKey(text);
      if (!dedupeKey || seenText.has(dedupeKey)) continue;
      seenText.add(dedupeKey);

      matches.push({
        entryId: entry.id,
        text,
        signals: checkIn.signals,
        ...(note ? { note } : {}),
        confirmedAt: checkIn.confirmedAt,
      });

      if (matches.length >= limit) return matches;
    }
  }

  return matches;
}
