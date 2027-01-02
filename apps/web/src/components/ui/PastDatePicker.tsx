import { useId, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { CalendarDays } from 'lucide-react';
import { DateGrid } from '../../features/schedule/DateGrid';
import { civil, local, shift } from '../../features/schedule/calendar';
import { EASE_EDITORIAL, SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

export interface PastDatePickerProps {
  /** Selected civil date in YYYY-MM-DD format. */
  value: string;
  onChange: (nextCivil: string) => void;
  /** Maximum selectable civil date (defaults to local today). */
  max?: string;
  ariaLabel?: string;
  compact?: boolean;
}

function formatShortCivil(day: string): string {
  return local(day).toLocaleDateString('es', { day: 'numeric', month: 'short' });
}

export function PastDatePicker({
  value,
  onChange,
  max,
  ariaLabel = 'Elegir fecha',
  compact = false,
}: PastDatePickerProps) {
  const reduced = useReducedMotion();
  const pillId = useId();
  const today = max ?? civil();
  const yesterday = shift(today, -1);
  const [calendarOpen, setCalendarOpen] = useState(false);

  const activeKind: 'today' | 'yesterday' | 'custom' =
    value === today ? 'today' : value === yesterday ? 'yesterday' : 'custom';

  const customLabel = activeKind === 'custom' ? formatShortCivil(value) : 'Otra fecha';

  const selectQuick = (next: string) => {
    triggerHaptic('selection');
    onChange(next);
    setCalendarOpen(false);
  };

  return (
    <div className="space-y-2">
      <div
        role="group"
        aria-label={ariaLabel}
        className="inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-full bg-[var(--bg-inset)] p-0.5 text-xs"
      >
        {(
          [
            { id: 'today' as const, label: 'Hoy', onClick: () => selectQuick(today) },
            { id: 'yesterday' as const, label: 'Ayer', onClick: () => selectQuick(yesterday) },
            {
              id: 'custom' as const,
              label: customLabel,
              onClick: () => {
                triggerHaptic('selection');
                setCalendarOpen((open) => !open);
              },
            },
          ] as const
        ).map((opt) => {
          const active = activeKind === opt.id || (opt.id === 'custom' && calendarOpen);
          return (
            <button
              key={opt.id}
              type="button"
              aria-pressed={active}
              aria-expanded={opt.id === 'custom' ? calendarOpen : undefined}
              onClick={opt.onClick}
              className={`relative z-10 inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full font-medium transition-colors ${
                compact ? '!min-h-8 !min-w-0 px-2.5 text-xs' : '!min-h-9 !min-w-0 px-3 text-xs'
              } ${active ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'}`}
            >
              {activeKind === opt.id && (
                <motion.span
                  layoutId={pillId}
                  transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                  className="absolute inset-0 -z-10 rounded-full bg-[var(--bg-elevated)]"
                />
              )}
              {opt.id === 'custom' && <CalendarDays size={13} aria-hidden="true" />}
              <span>{opt.label}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence initial={false}>
        {calendarOpen && (
          <motion.div
            initial={{ opacity: 0, y: reduced ? 0 : -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduced ? 0 : -4 }}
            transition={{ duration: reduced ? 0 : 0.18, ease: EASE_EDITORIAL }}
            className="rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] p-2.5"
          >
            <DateGrid
              value={value}
              max={today}
              pick={(day) => {
                triggerHaptic('selection');
                onChange(day);
                setCalendarOpen(false);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
