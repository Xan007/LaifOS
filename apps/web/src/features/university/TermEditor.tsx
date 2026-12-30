import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { academicTermSchema, type AcademicTerm, type Stage } from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { DateGrid } from '../schedule/DateGrid';
import { shortDate, shift } from '../schedule/calendar';
import { divideTerm } from './term';
import '../schedule/schedule.css';

type Range = Pick<AcademicTerm, 'start' | 'end'>;
type Field = { index: number; edge: keyof Range };

export function TermEditor({ term, stage, today, save, busy }: {
  stage?: Stage; term?: AcademicTerm; today: string; save: (value?: AcademicTerm) => void; busy: boolean;
}) {
  const [range, setRange] = useState<Range>(term ?? { start: today, end: shift(today, 111) });
  const [periods, update] = useState(() => term?.periods ?? divideTerm(range.start, range.end, 3));
  const [field, select] = useState<Field>();
  const [remove, confirm] = useState(false);
  const [manual, customize] = useState(!!term);
  const { start, end } = range;
  const valid = academicTermSchema.safeParse({ id: 'academic-term', start, end, periods, updatedAt: new Date().toISOString() });
  const current = field && (periods[field.index] ?? range);
  const canDivide = divideTerm(start, end, periods.length).length > 0;
  function distribute(count: number) {
    const parts = divideTerm(start, end, count);
    if (parts.length) { update(parts); customize(false); select(undefined); }
    else if (count < periods.length) update(periods.slice(0, count));
  }
  function pick(day: string) {
    if (!field) return;
    const { index, edge } = field;
    if (index === -1) {
      const next = { ...range, [edge]: day };
      setRange(next);
      const parts = divideTerm(next.start, next.end, periods.length);
      if (!manual && parts.length) update(parts);
    } else {
      customize(true);
      update(periods.map((p, i) => {
        if (i === index) return { ...p, [edge]: day };
        if (edge === 'end' && i === index + 1 && day >= p.start && p.start === shift(periods[index]!.end, 1))
          return { ...p, start: shift(day, 1) };
        if (edge === 'start' && i === index - 1 && day <= p.end && p.end === shift(periods[index]!.start, -1))
          return { ...p, end: shift(day, -1) };
        return p;
      }));
    }
    select(undefined);
  }
  function dates(label: string, item: Range, index: number) {
    const expanded = field?.index === index;
    return <div key={label}>
      <div className="grid grid-cols-[1fr_1.3fr_1.3fr] items-center gap-1">
        <span className="font-medium">{label}</span>
        {(['start', 'end'] as const).map(edge => {
          const active = expanded && edge === field.edge;
          return <Button key={edge} aria-expanded={active} aria-label={(edge === 'start' ? 'Inicio de ' : 'Fin de ') + label + ', ' + item[edge]}
            onClick={() => select(active ? undefined : { index, edge })}
            className="min-h-11 cursor-pointer rounded-xl text-xs tabular-nums hover:bg-[var(--bg-inset)] aria-expanded:bg-[var(--bg-inset)] aria-expanded:text-[var(--accent)]">
            {shortDate(item[edge], today)}
          </Button>;
        })}
      </div>
      {expanded && current && <div className="when my-2">
        <DateGrid key={field.edge} value={current[field.edge]} start={current.start} end={current.end} pick={pick} />
      </div>}
    </div>;
  }
  return <>
    <div>
      <div className="grid grid-cols-[1fr_1.3fr_1.3fr] text-center text-xs text-[var(--ink-soft)]"><span /> <span>Inicio</span><span>Fin</span></div>
      {dates('Semestre', range, -1)}
      {!term && stage && (stage.start !== start || stage.end !== end) && (
        <Button variant="quiet" className="max-w-full truncate" onClick={() => {
          setRange({ start: stage.start, end: stage.end });
          const parts = divideTerm(stage.start, stage.end, periods.length);
          update(parts.length ? parts : divideTerm(stage.start, stage.end, 1));
          customize(false);
          select(undefined);
        }}>Usar fechas de «{stage.title}»</Button>
      )}
    </div>
    <div className="flex items-center justify-between border-y border-[var(--line)] py-1">
      <span className="font-medium">Cortes</span>
      <div className="flex items-center gap-3">
        <IconButton variant="close" aria-label="Quitar último corte" disabled={periods.length <= 1}
          onClick={() => { select(undefined); if (manual) update(periods.slice(0, -1)); else distribute(periods.length - 1); }}><Minus size={15} /></IconButton>
        <span className="tabular-nums">{periods.length}</span>
        <IconButton variant="close" aria-label="Añadir corte" disabled={!divideTerm(start, end, periods.length + 1).length}
          onClick={() => {
            if (!manual) return distribute(periods.length + 1);
            const last = periods.at(-1)!;
            const split = divideTerm(last.start, last.end, 2);
            if (last.end < end) update([...periods, { start: shift(last.end, 1), end }]);
            else if (split.length) update([...periods.slice(0, -1), ...split]);
            else update([...periods, { start: end, end }]);
            select(undefined);
          }}><Plus size={15} /></IconButton>
      </div>
    </div>
    <div className="divide-y divide-[var(--line)]">
      {periods.map((p, i) => dates('Corte ' + (i + 1), p, i))}
    </div>
    {manual && canDivide && <Button variant="quiet" className="justify-self-start" onClick={() => distribute(periods.length)}>Repartir en partes iguales</Button>}
    {!valid.success && <p role="alert" className="text-xs font-medium text-[var(--danger)]">{end < start ? 'El fin debe ser posterior al inicio.' :
      !canDivide ? 'Faltan días para tantos cortes.' : 'Revisa las fechas. Los cortes deben estar en orden, dentro del semestre y sin cruces.'}</p>}
    <div className="app-sheet-actions border-t border-[var(--line)] pt-3">
      {term && <Button variant={remove ? 'danger' : 'quiet'} className="app-sheet-actions-start" disabled={busy} onClick={() => remove ? save() : confirm(true)}>{remove ? 'Confirmar' : 'Quitar fechas'}</Button>}
      <Button variant="primary" disabled={!valid.success || busy} onClick={() => valid.success && save({ ...valid.data, updatedAt: new Date().toISOString() })}>Guardar semestre</Button>
    </div>
  </>;
}
