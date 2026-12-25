import NumberFlow, { NumberFlowGroup } from '@number-flow/react';
import { Minus, Plus, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

export function RestTimerPill({
  remaining,
  total,
  hint,
  onAdjust,
  onSkip,
}: {
  remaining: number;
  total: number;
  hint?: string | null;
  onAdjust: (delta: number) => void;
  onSkip: () => void;
}) {
  const reduced = useReducedMotion();
  const safe = Math.max(0, Math.round(remaining));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const progress = total > 0 ? Math.min(1, Math.max(0, 1 - remaining / total)) : 0;

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.96 }}
      transition={SPRING_TACTILE}
      role="status"
      aria-live="polite"
      className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3.5 py-2.5"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-xs text-[var(--ink-soft)]">Descanso</span>
            <NumberFlowGroup>
              <span className="inline-flex items-baseline text-base font-semibold tabular-nums text-[var(--ink)]">
                <NumberFlow value={mins} format={{ minimumIntegerDigits: 2 }} />
                <span>:</span>
                <NumberFlow value={secs} format={{ minimumIntegerDigits: 2 }} />
              </span>
            </NumberFlowGroup>
          </div>
          {hint && (
            <p className="truncate text-[11px] text-[var(--ink-faint)]">{hint}</p>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              onAdjust(-15);
            }}
            aria-label="Restar 15 segundos"
            className="tr-press inline-flex min-h-8 cursor-pointer items-center gap-0.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs tabular-nums text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
          >
            <Minus size={12} /> 15s
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              onAdjust(15);
            }}
            aria-label="Sumar 15 segundos"
            className="tr-press inline-flex min-h-8 cursor-pointer items-center gap-0.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs tabular-nums text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
          >
            <Plus size={12} /> 15s
          </button>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Saltar descanso"
            className="tr-press grid size-8 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            <X size={14} />
          </button>
        </div>
      </div>
      <div className="mt-2 h-0.5 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
        <motion.div
          className="h-full origin-left rounded-full bg-[var(--accent)]"
          initial={false}
          animate={{ scaleX: progress }}
          transition={reduced ? { duration: 0 } : { duration: 0.2, ease: 'linear' }}
        />
      </div>
    </motion.div>
  );
}
