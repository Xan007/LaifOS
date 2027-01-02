import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton } from '../../components/ui/Controls';
import { civil } from '../schedule/calendar';
import { dayKey } from './dates';
import { color, leafFor } from './leaves';
import type { Habit } from './types';

interface Props {
  habit: Habit;
  burnedSet: ReadonlySet<string>;
  onSelectDay: (day: string, anchor: Element) => void;
}

export function HabitWeekStrip({ habit, burnedSet, onSelectDay }: Props) {
  const [weekOffset, setWeekOffset] = useState(0);
  const todayKey = dayKey();
  const weekStartOffset = weekOffset * 7 - 6;
  const visibleDays = Array.from({ length: 7 }, (_, i) => dayKey(weekStartOffset + i));
  const rangeLabel =
    weekOffset === 0
      ? 'Últimos 7 días'
      : `${new Date(visibleDays[0]).toLocaleDateString('es', { day: 'numeric', month: 'short' })} al ${new Date(visibleDays[6]).toLocaleDateString('es', { day: 'numeric', month: 'short' })}`;

  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="font-medium text-[var(--ink)]">{rangeLabel}</span>
        <div className="flex items-center gap-1">
          <IconButton
            aria-label="Semana anterior"
            onClick={() => setWeekOffset((w) => w - 1)}
            className="grid size-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]"
          >
            <ChevronLeft size={16} />
          </IconButton>
          <IconButton
            aria-label="Semana siguiente"
            disabled={weekOffset >= 0}
            onClick={() => setWeekOffset((w) => Math.min(0, w + 1))}
            className="grid size-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] disabled:opacity-35"
          >
            <ChevronRight size={16} />
          </IconButton>
        </div>
      </div>
      <div className="grid grid-cols-7 gap-1">
        {visibleDays.map((day) => {
          const leaf = leafFor(habit.log[day]);
          const isBurned = burnedSet.has(civil(new Date(day)));
          const isToday = day === todayKey;
          const negative = habit.log[day]?.filter((mark) => mark === 'neg').length ?? 0;
          const label = new Date(day).toLocaleDateString('es', { day: 'numeric', month: 'short' });
          return (
            <button
              key={day}
              type="button"
              onClick={(e) => onSelectDay(day, e.currentTarget)}
              aria-label={`${label}, ${leaf ? (leaf === 'full' ? 'hoja completa' : 'hoja mínima') : 'sin hoja'}`}
              className={`flex min-h-12 cursor-pointer flex-col items-center justify-center rounded-xl px-1 text-[11px] transition-colors hover:bg-[var(--bg-inset)] sm:text-xs ${
                isToday ? 'bg-[var(--bg-inset)]/70 font-medium text-[var(--ink)]' : 'text-[var(--ink-soft)]'
              }`}
            >
              <span>{new Date(day).toLocaleDateString('es', { weekday: 'short', day: 'numeric' })}</span>
              <span className="mt-1 flex items-center justify-center gap-1">
                <span
                  className={`size-2 rounded-full ${isBurned ? 'border border-[oklch(0.64_0.13_42)] bg-transparent' : ''}`}
                  style={!isBurned ? { background: leaf ? color(habit, leaf) : 'var(--line)' } : undefined}
                />
                {negative > 0 && <span className="tabular-nums text-[10px]">−{negative}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
