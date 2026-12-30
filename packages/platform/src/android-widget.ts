import type { HomeWidgetPayload } from './types.ts';

const color = (value?: string) =>
  typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value : undefined;
const count = (value = 0) => Number.isSafeInteger(value) ? Math.max(0, Math.min(value, 999)) : 0;

// Only public labels can leave the vault, even when discretion is off.
const labels = ['Empuje', 'Tirón', 'Pierna', 'Piernas', 'Pierna y Cuerda', 'Movilidad', 'Torso', 'Cuerpo completo'];

export function sanitizeHomeWidgetPayload(input: HomeWidgetPayload): HomeWidgetPayload {
  const total = count(input.total);
  const discrete = input.discrete !== false;
  return {
    morning: ['pending', 'in_progress', 'completed', 'dismissed'].includes(input.morning ?? '') ? input.morning : undefined,
    morningEnd: input.morning ? Math.min(15, Math.max(6, count(input.morningEnd ?? 13))) : undefined,
    theme: input.theme === 'light' ? 'light' : 'dark',
    primaryHex: color(input.primaryHex),
    accentHex: color(input.accentHex),
    week: input.week === undefined ? undefined : count(input.week),
    streak: input.streak === undefined ? undefined : count(input.streak),
    idle: input.idle === undefined ? undefined : count(input.idle),
    total,
    done: Math.min(total, count(input.done)),
    rest: input.rest === true,
    exercises: count(input.exercises),
    discrete,
    routine: discrete ? undefined : labels.find(label => label === input.routine),
  };
}
