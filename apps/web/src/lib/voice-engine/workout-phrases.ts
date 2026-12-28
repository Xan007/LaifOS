import {
  DEFAULT_COACH_PROMPT,
  WORKOUT_CUES,
  resolveAiProviders,
  runWithFallback,
  type UserSettings,
} from '@laifos/core';
import { createProxyAwareAiFetch } from '../ai/proxy-fetch';

const { prep, start, halfway, change, rest, last, done } = WORKOUT_CUES;
export const phraseSlots: readonly string[] = [prep, start, halfway, change, rest, last, done];

export function coachSystemPrompt(customPrompt?: string): string {
  const base = customPrompt?.trim() || DEFAULT_COACH_PROMPT;
  return [
    base,
    'Reglas de salida: español natural y hablado, cero clichés motivacionales, cero emojis, sin consejos largos ni asteriscos.',
  ].join('\n');
}

export function phrasePrompt(slots: readonly string[], style: string) {
  return [
    'Escribe avisos de entrenamiento en español. Tono ' + style + '.',
    'Conserva el sentido de cada aviso. Máximo seis palabras por frase. Sin emojis ni consejos.',
    'Devuelve solo un objeto JSON con cada número como clave y su frase como valor.',
    slots.map((slot, i) => (i + 1) + '. ' + slot).join(' '),
  ].join('\n');
}

export function coachPackPrompt(slots: readonly string[], includeCheers: boolean, deliveryStyle?: string): string {
  const lines = [
    'Escribe los avisos de entrenamiento conservando el sentido exacto de cada uno (máximo 6 palabras por aviso).',
    ...(deliveryStyle?.trim() ? ['Entonación objetivo de la voz: ' + deliveryStyle.trim() + '.'] : []),
    ...(includeCheers
      ? [
          'Incluye además una clave "cheers" con un arreglo de 6 porras cortas (máximo 8 palabras cada una) para decir en medio de un ejercicio exigente y ayudar a sostener el ritmo sin sonar cliché ni robótico.',
        ]
      : []),
    'Devuelve SOLO un objeto JSON válido con las claves numéricas "1"..' + String(slots.length) + (includeCheers ? ' y "cheers".' : '.'),
    slots.map((slot, i) => (i + 1) + '. ' + slot).join(' '),
  ];
  return lines.join('\n');
}

function cleanSpokenLine(raw: unknown, maxLen: number, maxWords: number): string | null {
  if (typeof raw !== 'string') return null;
  const line = raw.trim().replace(/\s+/g, ' ');
  if (!line || line.length > maxLen || line.split(' ').length > maxWords || /[<>{}\[\]]|https?:/i.test(line)) return null;
  return line;
}

export function parsePhrases(content: string, slots: readonly string[]): Record<string, string> | null {
  if (!slots.length || content.length > 12000) return null;
  try {
    const payload: unknown = JSON.parse(content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1));
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return null;
    const map = payload as Record<string, unknown>;
    const result: Record<string, string> = {};
    for (const [i, slot] of slots.entries()) {
      const line = cleanSpokenLine(map[i + 1], 72, 8);
      if (!line) return null;
      result[slot] = line;
    }
    if (new Set(Object.values(result)).size !== slots.length) return null;
    return result;
  } catch {
    return null;
  }
}

export function parseCoachPack(
  content: string,
  slots: readonly string[],
  includeCheers: boolean,
): { cues: Record<string, string>; cheers?: string[] } | null {
  const cues = parsePhrases(content, slots);
  if (!cues) return null;
  if (!includeCheers) return { cues };
  try {
    const payload = JSON.parse(content.slice(content.indexOf('{'), content.lastIndexOf('}') + 1)) as Record<string, unknown>;
    if (!Array.isArray(payload.cheers)) return null;
    const seen = new Set<string>();
    const cheers: string[] = [];
    for (const item of payload.cheers) {
      const line = cleanSpokenLine(item, 90, 10);
      if (!line) continue;
      const norm = line.toLowerCase();
      if (seen.has(norm)) continue;
      seen.add(norm);
      cheers.push(line);
      if (cheers.length >= 8) break;
    }
    if (cheers.length < 3) return null;
    return { cues, cheers };
  } catch {
    return null;
  }
}

export async function generateWorkoutPhrases(
  settings: UserSettings, slots: readonly string[], prompt: string, signal: AbortSignal,
) {
  const providers = resolveAiProviders(settings);
  const result = await runWithFallback({
    messages: [{ role: 'user', content: prompt }],
    signal,
    maxTokens: 1600,
  }, {
    providers,
    chain: settings.aiFallbackChain,
    fetchForProvider: id => createProxyAwareAiFetch({ [id]: providers[id] }),
    acceptsContent: text => Boolean(parsePhrases(text, slots)),
  });
  signal.throwIfAborted();
  const phrases = parsePhrases(result.content, slots);
  if (!phrases) throw new Error('Respuesta incompleta.');
  return phrases;
}

export async function generateCoachPack(
  settings: UserSettings,
  slots: readonly string[],
  systemPrompt: string,
  userPrompt: string,
  includeCheers: boolean,
  signal: AbortSignal,
) {
  const providers = resolveAiProviders(settings);
  const result = await runWithFallback({
    systemPrompt,
    messages: [{ role: 'user', content: userPrompt }],
    signal,
    maxTokens: 1800,
  }, {
    providers,
    chain: settings.aiFallbackChain,
    fetchForProvider: id => createProxyAwareAiFetch({ [id]: providers[id] }),
    acceptsContent: text => Boolean(parseCoachPack(text, slots, includeCheers)),
  });
  signal.throwIfAborted();
  const pack = parseCoachPack(result.content, slots, includeCheers);
  if (!pack) throw new Error('Respuesta incompleta.');
  return pack;
}
