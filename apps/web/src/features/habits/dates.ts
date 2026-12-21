/** Weekday index 0=Lunes ... 6=Domingo */
export const WEEKDAY_LABELS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'] as const;

export const dayNames = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export function dayKey(offset = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  return date.toDateString();
}

export function getTodayWeekdayIndex(): number {
  const jsDay = new Date().getDay();
  return (jsDay + 6) % 7;
}

export const MAX_PINNED_IN_HOY = 3;
