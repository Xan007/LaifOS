import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { TactileCheck } from '../../../components/ui/TactileCheck';

export function ThoughtStepCheck({ step }: { step: string }) {
  const [checked, setChecked] = useState(false);
  const reduced = useReducedMotion();

  return (
    <section className="border-t border-[var(--line)] py-5">
      <p className="mb-3 text-xs font-medium text-[var(--ink-faint)]">Un paso pequeño ahora</p>
      <motion.button
        type="button"
        whileTap={reduced ? undefined : { scale: 0.985 }}
        onClick={() => setChecked((prev) => !prev)}
        aria-pressed={checked}
        className="flex w-full cursor-pointer items-start gap-3 rounded-xl py-1 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      >
        <TactileCheck
          checked={checked}
          size={13}
          className={`mt-0.5 h-5 w-5 border transition-colors ${
            checked
              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
              : 'border-[var(--line)] bg-[var(--bg-elevated)] text-transparent'
          }`}
        />
        <span
          className={`text-[15px] leading-relaxed transition-opacity ${
            checked ? 'text-[var(--ink-soft)] line-through opacity-75' : 'text-[var(--ink)]'
          }`}
        >
          {step}
        </span>
      </motion.button>
    </section>
  );
}
