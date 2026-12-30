import type { AcademicTerm } from '@laifos/core';
import { ProgressLine } from '../today/ProgressLine';
import { shortDate } from '../schedule/calendar';
import { describeTerm } from './term';

export function TermSummary({ term, today }: { term: AcademicTerm; today: string }) {
  const p = describeTerm(term, today);
  return <span className="grid gap-2 text-left text-xs tabular-nums">
    <span className="flex flex-wrap items-baseline justify-between gap-1">
      <span className="text-sm font-medium">{p.label}</span>
      <span className="text-[var(--ink-soft)]">{p.active ? 'Hasta el ' + shortDate(p.active.end, today) : 'Semestre'}</span>
    </span>
    <ProgressLine range={term} today={today} parts={term.periods} />
    <span className="flex flex-wrap justify-between gap-1 text-[var(--ink-soft)]">
      {today >= term.start && today <= term.end && <span>Semana {p.week} de {p.weeks}</span>}
      <span>{shortDate(term.start, today)} – {shortDate(term.end, today)}</span>
    </span>
  </span>;
}
