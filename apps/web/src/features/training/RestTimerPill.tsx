import { Minus, Pause, Play, Plus } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

export function RestTimerPill({
  remaining,
  total,
  hint,
  paused = false,
  autoFlow = false,
  onTogglePause,
  onAdjust,
  onSkip,
}: {
  remaining: number;
  total: number;
  hint?: string | null;
  paused?: boolean;
  autoFlow?: boolean;
  onTogglePause?: () => void;
  onAdjust: (delta: number) => void;
  onSkip: () => void;
}) {
  const reduced = useReducedMotion();
  const safe = Math.max(0, Math.round(remaining));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  const progress = total > 0 ? Math.min(1, Math.max(0, 1 - remaining / total)) : 0;
  const nextName = hint?.replace(/^Sigue:\s*/i, '').trim() || '';
  const restGuidance = paused
    ? `Descanso en pausa — reanuda para seguir${nextName ? ' con ' + nextName : ''}`
    : autoFlow
    ? nextName
      ? `Descansa. Al llegar a 00:00 arranca solo — sigue ${nextName}.`
      : 'Descansa. Al llegar a 00:00 arranca solo.'
    : nextName
      ? `Descansa. Te avisamos al llegar a 00:00 — sigue ${nextName}.`
      : 'Descansa. Te avisamos al llegar a 00:00.';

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
      <div className="flex flex-col items-center justify-center gap-1 text-center">
        <div className="min-w-0">
          <div className="flex flex-col gap-0.5">
            <span className="text-sm text-[var(--ink-soft)]">
              {paused ? null : autoFlow ? 'Descanso automático' : 'Descanso'}
            </span>
            <span className="text-xl font-semibold tabular-nums text-[var(--ink)]">
              {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
            </span>
          </div>
          <p className="break-words text-xs text-[var(--ink-soft)]">{restGuidance}</p>
        </div>
        <div className="mx-auto flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              onAdjust(-15);
            }}
            aria-label="Restar 15 segundos"
            className="tr-press inline-flex min-h-12 min-w-12 justify-center cursor-pointer items-center gap-0.5 rounded-full bg-[var(--bg-inset)] px-2 text-sm tabular-nums text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
          >
            <Minus size={12} /> 15s
          </button>
          {onTogglePause && (
            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                onTogglePause();
              }}
              aria-label={paused ? 'Reanudar descanso' : 'Pausar descanso'}
              className="tr-press inline-flex min-h-12 min-w-12 justify-center cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-inset)] px-2.5 text-sm text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
            >
              {paused ? <Play size={13} /> : <Pause size={13} />}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('selection');
              onAdjust(15);
            }}
            aria-label="Sumar 15 segundos"
            className="tr-press inline-flex min-h-12 min-w-12 justify-center cursor-pointer items-center gap-0.5 rounded-full bg-[var(--bg-inset)] px-2 text-sm tabular-nums text-[var(--ink)] hover:bg-[var(--bg-canvas)]"
          >
            <Plus size={12} /> 15s
          </button>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Saltar descanso"
            className="tr-press grid min-h-12 min-w-12 cursor-pointer place-items-center rounded-full px-2 text-sm font-medium text-[var(--accent)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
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
