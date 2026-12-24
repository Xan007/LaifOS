import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EASE_EDITORIAL } from '../../lib/motion';

export function RollingNumber({
  value,
  ariaLabel,
  className = 'rolling tabular-nums',
}: {
  value: string;
  ariaLabel?: string;
  className?: string;
}) {
  const reduced = useReducedMotion();
  const chars = [...value];
  return (
    <strong className={`inline-flex items-baseline ${className}`} aria-label={ariaLabel ?? value}>
      {chars.map((char, i, all) => (
        <span key={all.length - i} aria-hidden="true" className="grid overflow-hidden">
          <AnimatePresence initial={false}>
            <motion.span
              key={char}
              className="col-start-1 row-start-1"
              initial={{ y: '65%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '-65%', opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.24, ease: EASE_EDITORIAL }}
            >
              {char}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </strong>
  );
}
