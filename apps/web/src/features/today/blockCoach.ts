import { resolveAiProviders, runWithFallback, type UserSettings } from '@laifos/core';
import { createProxyAwareAiFetch } from '../../lib/ai/proxy-fetch';

export interface BlockCoachScript {
  start: string;
  early: string;
  halfway: string;
  almost: string;
  done: string;
  nudges: string[];
}

export type BlockCheckpoint = 'start' | 'early' | 'halfway' | 'almost' | 'done';

export function fallbackBlockLines(title: string, minutes: number): BlockCoachScript {
  const clean = title.trim();
  const focus = clean ? `con ${clean}` : 'con este bloque';
  return {
    start: `Arrancamos ${focus}. Son solo ${minutes} minutos, con lo que alcances basta.`,
    early: 'Buen ritmo. Quédate solo en este pedazo que estás haciendo ahora.',
    halfway: 'Ya vamos por la mitad. Si te dispersaste, vuelve tranquilo sin regañarte.',
    almost: 'Último tramo. Ve cerrando lo que tengas en la mano.',
    done: 'Tiempo cumplido. Ya cumpliste, puedes parar tranquilo.',
    nudges: [
      'Haz solo lo más obvio que tienes enfrente.',
      'No busques que quede perfecto, solo avanza un poco.',
      'Suelta los hombros y sigue un minuto más.',
    ],
  };
}

export function buildBlockCoachPrompt(title: string, minutes: number, tone?: string): string {
  const taskLine = title.trim()
    ? `Tarea: ${JSON.stringify(title.trim())}`
    : 'Tarea: bloque libre de enfoque';
  return [
    taskLine,
    `Duración: ${minutes} minutos.`,
    tone?.trim() ? `Tono: ${tone.trim()}.` : 'Tono: cercano, tranquilo y real.',
    'Escribe frases cortas habladas en español natural para acompañar este bloque con voz.',
    'Cero clichés motivacionales, cero emojis, cero asteriscos, cero regaños.',
    'Si es de 2 a 5 minutos, que sea muy ligero y al grano.',
    'Devuelve SOLO un objeto JSON válido con las claves exactas:',
    '{"start":"...","early":"...","halfway":"...","almost":"...","done":"...","nudges":["...","...","..."]}',
    'Cada frase debe tener entre 6 y 16 palabras y máximo 140 caracteres.',
  ].join('\n');
}

function cleanLine(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const normalized = raw.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!normalized || normalized.length > 160 || /[<>{}\[\]]|https?:/i.test(normalized)) return null;
  return normalized;
}

export function parseBlockCoachScript(raw: string): BlockCoachScript | null {
  if (!raw || raw.length > 8000) return null;
  const firstBrace = raw.indexOf('{');
  const lastBrace = raw.lastIndexOf('}');
  if (firstBrace < 0 || lastBrace <= firstBrace) return null;
  try {
    const parsed = JSON.parse(raw.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
    const start = cleanLine(parsed.start);
    const early = cleanLine(parsed.early);
    const halfway = cleanLine(parsed.halfway);
    const almost = cleanLine(parsed.almost);
    const done = cleanLine(parsed.done);
    if (!start || !early || !halfway || !almost || !done) return null;
    const rawNudges = Array.isArray(parsed.nudges) ? parsed.nudges : [];
    const nudges = rawNudges.map(cleanLine).filter((item): item is string => Boolean(item)).slice(0, 4);
    if (nudges.length === 0) return null;
    return { start, early, halfway, almost, done, nudges };
  } catch {
    return null;
  }
}

export async function generateBlockCoachScript(
  settings: UserSettings,
  title: string,
  minutes: number,
  signal: AbortSignal,
): Promise<BlockCoachScript | null> {
  const chain = settings.aiFallbackChain.filter((entry) => entry.enabled);
  if (chain.length === 0) return null;
  const providers = resolveAiProviders(settings);
  try {
    const result = await runWithFallback(
      {
        messages: [{ role: 'user', content: buildBlockCoachPrompt(title, minutes, settings.assistantTone) }],
        signal,
        maxTokens: 500,
      },
      {
        providers,
        chain,
        fetchForProvider: (id) => createProxyAwareAiFetch({ [id]: providers[id] }),
        acceptsContent: (text) => Boolean(parseBlockCoachScript(text)),
      },
    );
    if (signal.aborted) return null;
    return parseBlockCoachScript(result.content);
  } catch {
    return null;
  }
}

export function resolveBlockCheckpoint(elapsedSec: number, totalSec: number): BlockCheckpoint | null {
  if (totalSec <= 0) return null;
  const remainingSec = totalSec - elapsedSec;
  if (remainingSec <= 0) return 'done';
  if (elapsedSec <= 2) return 'start';
  const almostThreshold = totalSec >= 180 ? 45 : 20;
  if (remainingSec <= almostThreshold && remainingSec > 5) return 'almost';
  if (totalSec >= 120 && elapsedSec >= totalSec * 0.5 && elapsedSec < totalSec * 0.58) return 'halfway';
  if (totalSec >= 240 && elapsedSec >= totalSec * 0.25 && elapsedSec < totalSec * 0.35) return 'early';
  return null;
}
