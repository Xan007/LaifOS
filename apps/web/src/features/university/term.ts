import type { AcademicTerm } from '@laifos/core';
import { shift, shortDate } from '../schedule/calendar';
import { stageProgress } from '../today/stageProgress';

export function divideTerm(start: string, end: string, count: number) {
  const total = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
  if (total < count || count < 1) return [];
  return Array.from({ length: count }, (_, i) => ({
    start: shift(start, Math.floor(i * total / count)),
    end: shift(start, Math.floor((i + 1) * total / count) - 1),
  }));
}

export function describeTerm(term: AcademicTerm, today: string) {
  const progress = stageProgress(term, today);
  const index = term.periods.findIndex(p => p.start <= today && today <= p.end);
  const next = term.periods.findIndex(p => p.start > today);
  const active = term.periods[index];
  const label = today < term.start ? 'Empieza el ' + shortDate(term.start, today)
    : today > term.end ? 'Terminó el ' + shortDate(term.end, today)
    : index >= 0 ? 'Corte ' + (index + 1) + ' de ' + term.periods.length
    : next >= 0 ? 'Corte ' + (next + 1) + ' desde el ' + shortDate(term.periods[next]!.start, today) : 'Cortes terminados';
  return { ...progress, active, index, label };
}
