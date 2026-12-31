import { Fragment, useState } from 'react';
import { motion } from 'motion/react';
import { ChevronDown, Sun, CalendarDays, CalendarClock, GraduationCap, Cloud, Layers, CheckCircle2 } from 'lucide-react';
import { Chip } from '../../components/ui/Controls';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { filters, horizons, type PendingState } from './hooks/usePending';

const filterIcons = {
  today: Sun,
  week: CalendarDays,
  upcoming: CalendarClock,
  tasks: GraduationCap,
  someday: Cloud,
  all: Layers,
  done: CheckCircle2,
} as const;

export function PendingFilters({ state }: { state: PendingState }) {
  const { view } = state;
  const [expanded, setExpanded] = useState(false);
  return (
    <nav
      aria-label="Vistas de pendientes"
      data-no-swipe="true"
      data-expanded={expanded} className="todo-filters mb-4 flex-wrap"
    >
      {filters.map((key) => {
        const active = view === key;
        const Icon = filterIcons[key];
        const count = state.counts(key);
        return (
          <Fragment key={key}>
            {key === 'done' && <span className="todo-filters-sep" aria-hidden="true" />}
            <Chip
              aria-label={horizons[key]}
              aria-pressed={active}
              data-extra={key !== 'today' && key !== 'all' && !active}
              onClick={() => {
                if (!active) triggerHaptic('selection');
                state.filter(key);
                setExpanded(false);
              }}
              className={`relative inline-flex min-h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-xs transition-colors ${
                active
                  ? 'font-medium text-[var(--ink)]'
                  : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="pending-filter-active"
                  transition={SPRING_TACTILE}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 rounded-full bg-[var(--bg-inset)]"
                />
              )}
              <Icon
                size={14}
                className={`relative z-10 shrink-0 ${active ? 'text-[var(--accent)]' : 'text-[var(--ink-faint)]'}`}
              />
              <span className="relative z-10">{horizons[key]}</span>
              {count > 0 && (
                <span
                  className={`relative z-10 text-[11px] tabular-nums ${
                    active ? 'text-[var(--ink-soft)]' : 'text-[var(--ink-faint)]'
                  }`}
                >
                  {count}
                </span>
              )}
            </Chip>
          </Fragment>
        );
      })}
      <button type="button" className="todo-more cursor-pointer inline-flex items-center gap-1 text-[var(--ink-soft)]"
        aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? 'Menos' : 'Más filtros'} <ChevronDown size={14} className={expanded ? 'rotate-180' : ''} />
      </button>
    </nav>
  );
}
