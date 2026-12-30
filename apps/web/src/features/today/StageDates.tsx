import { useState } from 'react';
import { Repeat2 } from 'lucide-react';
import { Button, Chip, Input } from '../../components/ui/Controls';
import { DateGrid } from '../schedule/DateGrid';
import { shift, shortDate } from '../schedule/calendar';
import { anchorDate, cycleDate, moveRange, type StageRange, type StageRepeat } from './stageSchedule';

const units = {
  day: ['día', 'días'], week: ['semana', 'semanas'],
  month: ['mes', 'meses'], year: ['año', 'años'],
} as const;

export function repeatLabel({ every, unit }: StageRepeat) {
  return every === 1 ? `Cada ${units[unit][0]}` : `Cada ${every} ${units[unit][1]}`;
}

export function repeatError(range: StageRange) {
  const { repeat } = range;
  if (!repeat) return '';
  if (!Number.isInteger(repeat.every) || repeat.every < 1 || repeat.every > 999) return 'Elige un intervalo entre 1 y 999.';
  const next = cycleDate(anchorDate(range), repeat, 1);
  if (next.length !== 10) return 'Elige un intervalo más corto.';
  if (repeat.until && repeat.until < next) return 'Amplía la fecha límite para incluir al menos una repetición.';
  return '';
}

export function StageDates({ range, today, change, setRepeat, open }: {
  range: StageRange;
  today: string;
  change: (dates: Pick<StageRange, 'start' | 'end'>) => void;
  setRepeat: (repeat?: StageRepeat) => void;
  open: 'start' | null;
}) {
  const { start, end, kind, repeat } = range;
  const [picking, pick] = useState<'start' | 'end' | 'until' | null>(open);
  const [expanded, expand] = useState(Boolean(repeatError(range)));
  const countdown = kind === 'countdown';
  const error = repeatError(range);
  const next = repeat && repeat.every > 0 ? cycleDate(anchorDate(range), repeat, 1) : undefined;
  const value = picking === 'start' ? start : picking === 'end' ? end : repeat?.until ?? next ?? end;

  function select(day: string) {
    if (picking === 'start') {
      change(moveRange(range, day));
    } else if (picking === 'end') {
      change({ start: day < start ? day : start, end: day });
    } else if (repeat) {
      setRepeat({ ...repeat, until: day });
    }
    pick(null);
  }

  return (
    <div className="when grid gap-2">
      {countdown && (
        <div className="when-options">
          {([['+3 días', 3, 'day'], ['+1 semana', 1, 'week'], ['+15 días', 15, 'day'], ['+1 mes', 1, 'month']] as const)
            .map(([label, amount, unit]) => (
              <Button key={label} onClick={() => {
                change({ start, end: shift(end, amount, unit) });
                pick(null);
              }}>{label}</Button>
            ))}
        </div>
      )}
      <div className="flex flex-wrap gap-1">
        {(['start', 'end'] as const).map(key => (
          <Chip key={key} className="grow bg-[var(--bg-inset)]" aria-pressed={picking === key}
            onClick={() => pick(picking === key ? null : key)}>
            {key === 'start' ? 'Desde' : 'Hasta'} {shortDate(range[key], today)}
          </Chip>
        ))}
      </div>
      {picking && picking !== 'until' && (
        <>
          {picking === 'start' && <p className="when-hint">Al mover el inicio se conserva la duración.</p>}
          <DateGrid key={picking} value={value} start={start} end={end} pick={select} />
        </>
      )}
      <Button className="when-toggle flex items-center gap-2 text-left" aria-expanded={expanded}
        onClick={() => { expand(!expanded); pick(null); }}>
        <Repeat2 size={15} /> Repetir
        <span className="ml-auto">{repeat ? repeatLabel(repeat) + (repeat.until ? ' hasta ' + shortDate(repeat.until, today) : '') : 'Una sola vez'}</span>
      </Button>
      {expanded && (
        <>
          <div className="when-options" role="group" aria-label="Frecuencia">
            <Chip aria-pressed={!repeat} onClick={() => { setRepeat(); pick(null); }}>Una vez</Chip>
            {(Object.keys(units) as StageRepeat['unit'][]).map(unit => (
              <Chip key={unit} aria-pressed={repeat?.unit === unit}
                onClick={() => { setRepeat({ ...repeat, every: repeat?.every || 1, unit }); pick(null); }}>
                {units[unit][0]}
              </Chip>
            ))}
          </div>
          {repeat && (
            <>
              <div className="when-options">
                Cada
                <Input aria-label="Intervalo" className="when-amount rounded-lg bg-[var(--bg-inset)]" inputMode="numeric" maxLength={3}
                  value={repeat.every || ''} onChange={event => {
                    if (/^\d*$/.test(event.target.value)) setRepeat({ ...repeat, every: Number(event.target.value) });
                  }} />
                {units[repeat.unit][repeat.every === 1 ? 0 : 1]}
                <Chip aria-pressed={picking === 'until'} disabled={!next || next.length !== 10}
                  onClick={() => pick(picking === 'until' ? null : 'until')}>
                  {repeat.until ? 'Hasta ' + shortDate(repeat.until, today) : 'Añadir fecha final'}
                </Chip>
                {repeat.until && <Button onClick={() => { setRepeat({ ...repeat, until: undefined }); pick(null); }}>Sin límite</Button>}
              </div>
              {picking === 'until' && next && next.length === 10 && (
                <DateGrid key={value} value={value} pick={select} />
              )}
              {next && !error && (
                <p className="when-hint">
                  {countdown ? 'Siguiente fecha' : 'Siguiente inicio'}: {shortDate(next, today)}.
                  {!countdown && next <= end && ' El progreso se reinicia al empezar cada ciclo.'}
                </p>
              )}
            </>
          )}
        </>
      )}
      {error && <p role="alert" className="text-xs text-[var(--danger)]">{error}</p>}
    </div>
  );
}
