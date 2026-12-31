import { useState } from 'react';
import { CalendarDays, ChevronDown, Minus, Plus } from 'lucide-react';
import type { RepeatRule, Timing } from '@laifos/core';
import { Button, Chip, IconButton, Input } from '../../components/ui/Controls';
import { DateGrid } from './DateGrid';
import { civil, daily, days, describe, monthEnd, occurrence, shift, shortDate, sunday, weekday } from './calendar';
import './schedule.css';

interface Props {
  value?: Timing;
  change: (next?: Timing) => void;
  expanded?: boolean;
  history?: string[];
}

function Amount({ value, change, max }: { value: number; change: (n: number) => void; max: number }) {
  return (
    <span className="inline-flex items-center tabular-nums">
      <IconButton aria-label="Reducir" disabled={value <= 1} onClick={() => change(value - 1)}><Minus size={14} /></IconButton>
      <Input key={value} aria-label="Cantidad" inputMode="numeric" className="when-amount"
        defaultValue={value} onFocus={event => event.target.select()}
        onBlur={event => {
          const n = Number(event.target.value);
          if (Number.isInteger(n) && n > 0 && n <= max && n !== value) change(n);
          else event.target.value = String(value);
        }}
        onKeyDown={event => {
          if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur(); }
        }} />
      <IconButton aria-label="Aumentar" disabled={value >= max} onClick={() => change(value + 1)}><Plus size={14} /></IconButton>
    </span>
  );
}

export function SchedulePicker({ value, change, expanded, history }: Props) {
  const [open, toggle] = useState(false);
  const [field, select] = useState<'start' | 'until'>();
  const today = civil();
  const { repeat, start, until } = value ?? {};
  const range = !!start && !!until;
  function dates(start?: string, until?: string) {
    change(!start && !until && !repeat ? undefined : { ...value, start, until, resumeOn: undefined });
    select(undefined);
  }
  function rule(repeat?: RepeatRule) {
    change(!repeat && !start && !until ? undefined : { start, until, repeat });
    select(undefined);
  }
  function pick(day: string) {
    if (field === 'start') {
      dates(day, until && until < day ? day : until);
      if (until) select('until');
    }
    else dates(start && start > day ? day : start, day);
  }
  const presets: [string, string?, string?][] = [
    ['Sin fecha'], ['Hoy', today], ['Mañana', shift(today, 1)],
    ['Esta semana', today, sunday(today)], ['Este mes', today, monthEnd(today)],
  ];
  const summary = describe(value) || 'Sin fecha';
  return (
    <div className="when">
      {!expanded && (
        <Button className="when-toggle" aria-expanded={open} onClick={() => toggle(!open)}>
          <CalendarDays size={16} /> Cuándo
          <span className="ml-auto text-right">{summary}</span> <ChevronDown size={14} />
        </Button>
      )}
      {(open || expanded) && (
        <div className="space-y-2 py-1">
          <div className="when-options when-presets">
            {presets.map(([label, from, to]) => (
              <Chip key={label} aria-pressed={start === from && until === to} onClick={() => dates(from, to)}>
                {label}
              </Chip>
            ))}
          </div>
          <div className="when-options when-dates">
            <Chip aria-pressed={!!start && !until} onClick={() => { dates(start ?? today); select('start'); }}>
              {repeat ? 'Desde' : 'Fecha'}
            </Chip>
            <Chip aria-pressed={range} onClick={() => {
              dates(start ?? today, until && until >= (start ?? today) ? until : shift(start ?? today, 6));
              select('start');
            }}>Rango</Chip>
            <Chip aria-pressed={!!until && !start} onClick={() => { dates(undefined, until ?? today); select('until'); }}>
              Fecha límite
            </Chip>
          </div>
          {(start || until) && (
            <div className="when-options">
              {start && <Button aria-pressed={field === 'start'} onClick={() => select(field === 'start' ? undefined : 'start')}>
                {range || repeat ? 'Desde ' : ''}{shortDate(start)}
              </Button>}
              {until && <Button aria-pressed={field === 'until'} onClick={() => select(field === 'until' ? undefined : 'until')}>
                Hasta el {shortDate(until)}
              </Button>}
            </div>
          )}
          {field && range && <p className="when-hint">{field === 'start' ? 'Elige el primer día.' : 'Elige el último día.'}</p>}
          {field && <DateGrid start={start} end={until} key={field} value={value?.[field] ?? today} pick={pick} />}
          <p className="border-t border-[var(--line)] pt-3 font-medium">Repetir</p>
          <div className="when-options when-repeat">
            <Chip aria-pressed={!repeat} onClick={() => rule()}>Sin repetir</Chip>
            <Chip aria-pressed={repeat?.kind === 'interval'} onClick={() => rule(daily())}>Cada cierto tiempo</Chip>
            <Chip aria-pressed={repeat?.kind === 'weekdays'} onClick={() => rule({ kind: 'weekdays', days: [weekday(today)] })}>
              Días de la semana
            </Chip>
            <Chip aria-pressed={repeat?.kind === 'quota'} onClick={() => rule({ kind: 'quota', times: 1, period: 'week' })}>
              Veces por periodo
            </Chip>
          </div>
          {repeat?.kind === 'quota' && (
            <>
              <div className="when-options">
                <Amount value={repeat.times} max={99} change={times => rule({ ...repeat, times })} />
                {repeat.times === 1 ? 'vez' : 'veces'}
                {(['week', 'month'] as const).map(period => (
                  <Chip key={period} aria-pressed={repeat.period === period} onClick={() => rule({ ...repeat, period })}>
                    {period === 'week' ? 'por semana' : 'al mes'}
                  </Chip>
                ))}
              </div>
              <p className="when-hint">Tú eliges los días. Lo que quede no se acumula.</p>
            </>
          )}
          {repeat?.kind === 'interval' && (
            <>
              <div className="when-options">
                {([
                  ['Diario', 1, 'day'],
                  ['Semanal', 1, 'week'],
                  ['Quincenal', 2, 'week'],
                  ['Mensual', 1, 'month'],
                ] as const).map(([label, every, unit]) => (
                  <Chip
                    key={label}
                    aria-pressed={repeat.every === every && repeat.unit === unit}
                    onClick={() => rule({ ...repeat, every, unit })}
                  >
                    {label}
                  </Chip>
                ))}
              </div>
              <div className="when-options">
                Cada <Amount value={repeat.every} max={999} change={every => rule({ ...repeat, every })} />
                {(['day', 'week', 'month'] as const).map((unit, i) => (
                  <Chip key={unit} aria-pressed={repeat.unit === unit} onClick={() => rule({ ...repeat, unit })}>
                    {(repeat.every === 1 ? ['día', 'semana', 'mes'] : ['días', 'semanas', 'meses'])[i]}
                  </Chip>
                ))}
              </div>
              <p className="when-hint">El intervalo empieza al completar cada vuelta. Puedes escribir la cantidad.</p>
            </>
          )}
          {repeat?.kind === 'weekdays' && (
            <div className="grid grid-cols-7">
              {days.map((name, i) => {
                const selected = repeat.days.includes(i);
                return <Chip key={name} aria-pressed={selected} disabled={selected && repeat.days.length === 1}
                  onClick={() => rule({ ...repeat, days: selected ? repeat.days.filter(d => d !== i) : [...repeat.days, i] })}>
                  {name}
                </Chip>;
              })}
            </div>
          )}
          {repeat && (
            <div className="when-options">
              <Button onClick={() => change({ ...value, paused: !value?.paused })}>
                {value?.paused ? 'Reanudar' : 'Pausar repetición'}
              </Button>
              {!value?.paused && (
                <Button onClick={() => change({ ...value, resumeOn: value?.resumeOn && value.resumeOn > today
                  ? undefined : occurrence(value, history).skipTo })}>
                  {value?.resumeOn && value.resumeOn > today ? 'Deshacer salto' : repeat.kind === 'quota' ? 'Saltar este periodo' : 'Saltar próxima vez'}
                </Button>
              )}
            </div>
          )}
          {repeat && (start || until) && <p className="when-hint">Las fechas delimitan toda la serie.</p>}
          <p role="status" className={value ? "text-[var(--accent)]" : "sr-only"}>{value?.resumeOn && value.resumeOn > today ? describe(value, history) : summary}</p>
        </div>
      )}
    </div>
  );
}
