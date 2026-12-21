import { civil } from '../schedule/calendar';

export function todayEntry<T extends { createdAt: string }>(entries: readonly T[], now = new Date()) {
  const day = civil(now);
  return entries.find(entry => civil(new Date(entry.createdAt)) === day);
}
