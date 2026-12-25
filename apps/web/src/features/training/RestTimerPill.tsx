import { Minus, Plus, X } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { RollingNumber } from '../../components/ui/RollingNumber';
import { SPRING_TACTILE } from '../../lib/motion';

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.round(totalSeconds));
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export function RestTimerPill({
  remaining,
  total,
  onAdjust,
  onSkip,
}: {
  remaining: number;
  total: number;
  onAdjust: (delta: number) => void;
  onSkip: () => void;
}) {
  const reduced = useReducedMotion();
  const progress = total > 0 ? Math.min(1, Math.max(0, 1 - remaining / total)) : 0;

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: -12, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.96 }}
      transition={SPRING_TACTILE}
      role="status"
      aria-live="polite"
      className="relative overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--bg-elevated)] px-4 py-2.5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--ink-soft)]">Descanso</span>
          <RollingNumber value={formatClock(remaining)} className="text-base font-semibold tabular-nums text-[var(--ink)]" />
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onAdjust(-15)}
            aria-label="Restar 15 segundos"
            className="inline-flex min-h-8 cursor-pointer items-center gap-0.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
          >
            <Minus size={12} /> 15s
          </button>
          <button
            type="button"
            onClick={() => onAdjust(15)}
            aria-label="Sumar 15 segundos"
            className="inline-flex min-h-8 cursor-pointer items-center gap-0.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
          >
            <Plus size={12} /> 15s
          </button>
          <button
            type="button"
            onClick={onSkip}
            className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full px-2.5 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            <X size={13} /> Saltar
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
