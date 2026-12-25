import { motion, useReducedMotion } from 'motion/react';
import { SPRING_GENTLE } from '../../lib/motion';

export function RestoreProgressBar({
  done,
  total,
  label,
}: {
  done?: number;
  total?: number;
  label?: string;
}) {
  const reduced = Boolean(useReducedMotion());
  const determinate = typeof done === 'number' && typeof total === 'number' && total > 0;
  const fraction = determinate ? Math.max(0.06, Math.min(1, done / total)) : 0.35;

  return (
    <div className="space-y-2" role="progressbar" aria-label={label ?? 'Progreso'} aria-valuenow={determinate ? Math.round(fraction * 100) : undefined}>
      <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
        {determinate ? (
          <motion.div
            className="h-full w-full origin-left rounded-full bg-[var(--accent)]"
            initial={false}
            animate={{ scaleX: fraction }}
            transition={reduced ? { duration: 0 } : SPRING_GENTLE}
          />
        ) : (
          <motion.div
            className="h-full w-2/5 rounded-full bg-[var(--accent)]"
            initial={{ x: '-100%' }}
            animate={reduced ? { x: '75%' } : { x: ['-100%', '260%'] }}
            transition={reduced ? { duration: 0 } : { duration: 1.35, repeat: Infinity, ease: 'easeInOut' }}
          />
        )}
      </div>
      {label && <p role="status" className="text-center text-xs text-[var(--ink-soft)]">{label}</p>}
    </div>
  );
}
