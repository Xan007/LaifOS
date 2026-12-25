import { motion } from 'motion/react';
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
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="relative flex min-w-0 flex-1 items-center rounded-2xl border border-[var(--line)]/70 bg-[var(--bg-elevated)] p-1"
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
            aria-pressed={isCurrent}
            onClick={() => {
              if (!isCurrent) triggerHaptic('selection');
              onChange(item.id);
            }}
            className={`relative z-10 flex !min-h-9 !min-w-0 flex-1 cursor-pointer items-center justify-center rounded-xl px-2.5 text-[13px] font-medium transition-colors disabled:opacity-45 ${
              isCurrent ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)]'
            }`}
          >
            {isCurrent && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_TACTILE}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 -z-10 rounded-xl bg-[var(--bg-canvas)] shadow-[0_1px_2px_oklch(0_0_0/0.09)] dark:bg-[var(--bg-inset)]"
              />
            )}
            <span className="truncate">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
