import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

export function RestTimerPill({
  end,
  total,
  hint,
  onAdjust,
  onSkip,
}: {
  end: number;
  total: number;
  hint?: string | null;
  onAdjust: (delta: number) => void;
  onSkip: () => void;
}) {
  const reduced = useReducedMotion();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => { if (!document.hidden) setNow(Date.now()); };
    const id = window.setInterval(tick, 1000);
    document.addEventListener('visibilitychange',tick);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange',tick);
    };
  }, []);
  const remaining = Math.ceil((end-now)/1000);
  const safe = Math.max(0, remaining);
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="text-xs text-[var(--ink-soft)]">Descanso</span>
            <span className="text-5xl font-semibold tabular-nums text-[var(--ink)]">
              {mins}:{String(secs).padStart(2,'0')}
            </span>
          </div>
          {hint && (
            <p className="break-words text-sm text-[var(--ink-soft)]">{hint}</p>
          )}
        </div>
        <div className="flex flex-1 items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              onAdjust(-15);
            }}
            aria-label="Restar 15 segundos"
            className="tr-press inline-flex min-h-12 min-w-12 cursor-pointer items-center gap-0.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs tabular-nums text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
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
            className="tr-press inline-flex min-h-12 min-w-12 cursor-pointer items-center gap-0.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs tabular-nums text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
          >
            <Plus size={12} /> 15s
          </button>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Saltar descanso"
            className="tr-press grid min-h-12 min-w-16 font-semibold cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            Saltar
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
