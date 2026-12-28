import { useId } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';

export function VoiceSelector<T extends string>({ label, value, items, change }: {
  label: string;
  value: T;
  items: ReadonlyArray<{ id: T; label: string }>;
  change: (value: T) => void;
}) {
  const reduced = useReducedMotion();
  const id = useId();
  const cols = items.length === 4 ? 'grid-cols-4 rounded-full' : 'grid-cols-3 rounded-full';
  return (
    <div role="group" aria-label={label} className={`grid w-full min-w-0 ${cols} bg-[var(--bg-inset)] p-1`}>
      {items.map((item) => (
        <button type="button" key={item.id} aria-pressed={value === item.id}
          onClick={() => change(item.id)}
          className="relative isolate cursor-pointer min-h-11 touch-manipulation whitespace-nowrap rounded-full text-xs font-medium text-[var(--ink-soft)] aria-pressed:text-[var(--accent-ink)] sm:min-h-9">
          {item.id === value && <motion.span layoutId={id} aria-hidden
            transition={reduced ? { duration: 0 } : SPRING_TACTILE}
            className="absolute inset-0 -z-10 rounded-full bg-[var(--accent)]" />}
          {item.label}
        </button>
      ))}
    </div>
  );
}
