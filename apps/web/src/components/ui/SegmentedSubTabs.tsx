import { motion, useReducedMotion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

export interface SegmentedSubTabItem<T extends string> {
  id: T;
  label: string;
}

export function SegmentedSubTabs<T extends string>({
  items,
  active,
  onChange,
  layoutId,
  ariaLabel,
  disabled = false,
}: {
  items: readonly SegmentedSubTabItem<T>[];
  active: T;
  onChange: (next: T) => void;
  layoutId: string;
  ariaLabel: string;
  disabled?: boolean;
}) {
  const reduced = useReducedMotion();
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="relative flex min-w-0 flex-1 items-center gap-0.5 rounded-2xl bg-[var(--bg-elevated)] p-1"
      onKeyDown={event => {
        if (disabled || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
        const current = tabs.indexOf(event.target as HTMLButtonElement);
        if (current < 0) return;
        event.preventDefault();
        const step = event.key === 'ArrowRight' ? 1 : -1;
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
          : (current + step + tabs.length) % tabs.length;
        tabs[next]?.focus({ preventScroll: true });
        tabs[next]?.click();
      }}
    >
      {items.map((item) => {
        const isCurrent = active === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            disabled={disabled}
            aria-selected={isCurrent}
            tabIndex={isCurrent ? 0 : -1}
            onClick={() => {
              if (!isCurrent) triggerHaptic('selection');
              onChange(item.id);
            }}
            className={`relative z-10 flex !min-h-11 md:!min-h-9 !min-w-0 flex-auto cursor-pointer items-center justify-center rounded-xl px-1.5 text-sm max-[380px]:px-0.5 max-[380px]:text-xs font-medium transition-colors disabled:opacity-45 ${
              isCurrent ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            {isCurrent && (
              <motion.span
                layoutId={reduced ? undefined : layoutId}
                transition={reduced ? { duration: 0 } : SPRING_TACTILE}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 rounded-xl bg-[var(--bg-canvas)] dark:bg-[var(--bg-inset)]"
              />
            )}
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
