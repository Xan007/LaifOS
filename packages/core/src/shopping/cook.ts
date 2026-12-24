import type { RecipeStep, ShoppingGroup } from '../schemas/shopping.ts';

export interface CookTimer {
  id: string;
  label: string;
  endsAt: number;
  pausedRemainingMs?: number;
}

/**
 * Returns the step's explicit durationMinutes, or detects durations like
 * "8 min", "5-7 minutos", "1 hora", "1 a 2 h" from the step text.
 */
export function detectStepMinutes(step: Pick<RecipeStep, 'text' | 'durationMinutes'>): number | undefined {
  if (step.durationMinutes != null && step.durationMinutes > 0) return step.durationMinutes;
  const match = step.text
    .toLowerCase()
    .match(/(\d+(?:[.,]\d+)?)\s*(?:-|a|–)?\s*(\d+(?:[.,]\d+)?)?\s*(min(?:uto)?s?|h(?:ora)?s?)\b/);
  if (!match) return undefined;
  const rawUpper = (match[2] ?? match[1])?.replace(',', '.');
  const value = Number(rawUpper);
  if (!Number.isFinite(value) || value <= 0) return undefined;
  const isHours = (match[3] ?? '').startsWith('h');
  return Math.round(isHours ? value * 60 : value);
}

/**
 * Returns ingredients needed for a specific step. Uses step.ingredients when present,
 * otherwise matches group items whose name appears in step.text.
 */
export function stepIngredients(
  step: Pick<RecipeStep, 'text' | 'ingredients'>,
  groupItems: ShoppingGroup['items'],
): string[] {
  if (step.ingredients && step.ingredients.length > 0) return step.ingredients;
  const haystack = step.text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const matched: string[] = [];
  for (const item of groupItems) {
    const needle = item.name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();
    if (!needle || needle.length < 3) continue;
    const firstWord = needle.split(/\s+/)[0] ?? needle;
    if (haystack.includes(needle) || (firstWord.length >= 4 && haystack.includes(firstWord))) {
      matched.push(`${item.quantity} ${item.unit} ${item.name}`.trim());
    }
  }
  return matched;
}

export function scaleIngredientLabel(quantity: number, unit: string, name: string, scale = 1): string {
  const scaled = Number((quantity * (scale > 0 ? scale : 1)).toFixed(2));
  const cleanQty = Number.isInteger(scaled) ? String(scaled) : String(scaled).replace('.', ',');
  return `${cleanQty} ${unit} ${name}`.trim();
}

export function createTimer(id: string, label: string, minutes: number, now = Date.now()): CookTimer {
  return {
    id,
    label,
    endsAt: now + Math.max(1, minutes) * 60_000,
  };
}

export function remainingTimerMs(timer: CookTimer, now = Date.now()): number {
  if (timer.pausedRemainingMs != null) return Math.max(0, timer.pausedRemainingMs);
  return Math.max(0, timer.endsAt - now);
}

export function toggleTimer(timer: CookTimer, now = Date.now()): CookTimer {
  if (timer.pausedRemainingMs != null) {
    return {
      ...timer,
      endsAt: now + timer.pausedRemainingMs,
      pausedRemainingMs: undefined,
    };
  }
  return {
    ...timer,
    pausedRemainingMs: Math.max(0, timer.endsAt - now),
  };
}

export function formatTimerMs(ms: number): string {
  const totalSec = Math.ceil(Math.max(0, ms) / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function cookProgressKey(groupId: string): string {
  return `laifos:cook-progress:${groupId}`;
}
