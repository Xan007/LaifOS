import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Chip, IconButton } from '../../components/ui/Controls';
import { civil, days, first, local, monday, shift } from './calendar';

export function DateGrid({ value, pick, start, end }: { start?: string; end?: string; value: string; pick: (day: string) => void }) {
  const [month, show] = useState(() => first(value));
  const gridStart = monday(month);
  return (
    <div className="when-calendar">
      <div className="flex items-center justify-between">
        <IconButton aria-label="Mes anterior" onClick={() => show(shift(month, -1, 'month'))}>
          <ChevronLeft size={16} />
        </IconButton>
        <span aria-live="polite">{local(month).toLocaleDateString('es', { month: 'long', year: 'numeric' })}</span>
        <IconButton aria-label="Mes siguiente" onClick={() => show(shift(month, 1, 'month'))}>
          <ChevronRight size={16} />
        </IconButton>
      </div>
      <div className="grid grid-cols-7 text-center">
        {days.map(day => <span key={day} className="text-xs text-[var(--ink-soft)]">{day}</span>)}
        {Array.from({ length: 42 }, (_, i) => {
          const day = shift(gridStart, i);
          return (
            <Chip key={day} aria-pressed={day === value} aria-label={day}
              data-in-range={start && end && day >= start && day <= end}
              aria-current={day === civil() ? 'date' : undefined}
              className={first(day) === month ? '' : 'opacity-50'} onClick={() => pick(day)}>
              {local(day).getDate()}
            </Chip>
          );
        })}
      </div>
    </div>
  );
}
