import type { JournalEntry } from './types';

type Dated = Pick<JournalEntry, 'date' | 'id' | 'createdAt'>;

export function newestFirst(a: Dated, b: Dated) {
  return b.date.localeCompare(a.date) ||
    (b.createdAt ? Date.parse(b.createdAt) : 0) - (a.createdAt ? Date.parse(a.createdAt) : 0) ||
    a.id.localeCompare(b.id);
}

export function journalDays<T extends Dated>(entries: readonly T[], current: T) {
  const groups = new Map<string, T[]>();
  for (const entry of [...entries].sort(newestFirst)) {
    const day = groups.get(entry.date);
    if (day) day.push(entry);
    else groups.set(entry.date, [entry]);
  }
  const days = [...groups.values()];
  const index = days.findIndex((day) => day[0].date === current.date);
  const sameDay = days[index] ?? [current];
  return {
    days, sameDay, position: sameDay.findIndex((item) => item.id === current.id) + 1,
    previous: index < 0 ? undefined : days[index + 1]?.[0],
    next: days[index - 1]?.[0],
  };
}
