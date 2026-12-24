import type { AiChatRequest, AiChatResponse, HabitRoot } from '@laifos/core';
import type { Habit } from './types';

export interface HabitRootAiContext {
  hasConfiguredModel: boolean;
  fullAuto: boolean;
  modelSummary: string;
  runChat: (request: AiChatRequest) => Promise<AiChatResponse>;
}

export interface RootIdeaPromptInput {
  habit: Pick<Habit, 'label' | 'successDefinition' | 'minimalDefinition' | 'positiveLabel'>;
  parent: HabitRoot;
  existingRoots: readonly HabitRoot[];
  avoidIdeas: readonly string[];
}

export const ROOT_IDEAS_SYSTEM_PROMPT = [
  'Ayudas al usuario a destrabar un hábito en LaifOS.',
  'Sé breve, directo y aterrizado. Cero autoayuda barata, cero clichés motivacionales, cero emojis.',
  'Propón exactamente 3 ideas distintas, pequeñas y realistas que pueda probar hoy o esta semana.',
  'Cada idea debe ser 1 sola frase concreta (máximo 95 caracteres), en español natural.',
  'Responde SOLO JSON válido con esta forma: {"ideas":["...","...","..."]}.',
].join(' ');

export function buildRootIdeaUserMessage({
  habit,
  parent,
  existingRoots,
  avoidIdeas,
}: RootIdeaPromptInput): string {
  const full = habit.successDefinition || habit.positiveLabel;
  const previous = existingRoots
    .filter((root) => root.kind === 'experiment' && root.id !== parent.id)
    .map((root) => root.text.trim())
    .filter(Boolean)
    .slice(-5);

  const avoid = [...new Set([...previous, ...avoidIdeas].map((item) => item.trim()).filter(Boolean))];

  return [
    `Hábito: ${habit.label}`,
    full ? `Hoja completa: ${full}` : '',
    habit.minimalDefinition ? `Hoja mínima: ${habit.minimalDefinition}` : '',
    parent.kind === 'experiment'
      ? `Idea previa que quiere mejorar: ${parent.text}`
      : `Lo que lo frenó: ${parent.text}`,
    avoid.length > 0
      ? `Evita repetir o parecerte a:\n${avoid.map((item) => `- ${item}`).join('\n')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function cleanIdea(raw: string): string {
  return raw
    .trim()
    .replace(/^[-•*\d.)\s]+/, '')
    .replace(/^["«»“”]|["«»“”]$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 140);
}

function extractJsonObject(raw: string): string | null {
  const withoutThink = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)\s*```/i.exec(withoutThink);
  const body = fenced ? fenced[1].trim() : withoutThink;
  const first = body.indexOf('{');
  const last = body.lastIndexOf('}');
  if (first !== -1 && last > first) return body.slice(first, last + 1);
  return null;
}

export function parseRootIdeas(raw: string, avoid: readonly string[] = []): string[] {
  const blocked = new Set(avoid.map((item) => item.trim().toLowerCase()));
  const seen = new Set<string>();
  const out: string[] = [];

  const push = (candidate: unknown) => {
    if (typeof candidate !== 'string') return;
    const cleaned = cleanIdea(candidate);
    if (!cleaned || cleaned.length < 4) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key) || blocked.has(key)) return;
    seen.add(key);
    out.push(cleaned);
  };

  const json = extractJsonObject(raw);
  if (json) {
    try {
      const parsed: unknown = JSON.parse(json);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const record = parsed as Record<string, unknown>;
        const list = record.ideas ?? record.options ?? record.opciones;
        if (Array.isArray(list)) {
          for (const item of list) {
            push(item);
            if (out.length === 3) return out;
          }
        }
      }
    } catch {
      // Fallback to line parsing below.
    }
  }

  if (out.length > 0) return out;

  const cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
  for (const line of cleaned.split(/\r?\n/)) {
    if (!line.trim()) continue;
    if (/^```/.test(line.trim())) continue;
    push(line);
    if (out.length >= 3) break;
  }

  return out;
}
