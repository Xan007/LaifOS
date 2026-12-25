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
    <strong
      className={`inline-flex items-center leading-none ${className}`}
      aria-label={ariaLabel ?? value}
    >
      {chars.map((char, i, all) => {
        const isDigit = char >= '0' && char <= '9';
        if (!isDigit) {
          return (
            <span
              key={`sep-${all.length - i}`}
              aria-hidden="true"
              className="inline-flex h-[1em] items-center leading-none"
            >
              {char}
            </span>
          );
        }
        return (
          <span
            key={all.length - i}
            aria-hidden="true"
            className="relative inline-grid h-[1em] min-w-[0.62em] overflow-hidden align-top leading-none"
          >
            <AnimatePresence initial={false} mode="popLayout">
              <motion.span
                key={char}
                className="col-start-1 row-start-1 inline-flex h-[1em] items-center justify-center leading-none"
                initial={reduced ? { opacity: 0 } : { y: '100%', opacity: 0 }}
                animate={{ y: '0%', opacity: 1 }}
                exit={reduced ? { opacity: 0 } : { y: '-100%', opacity: 0 }}
                transition={{ duration: reduced ? 0 : 0.2, ease: EASE_EDITORIAL }}
              >
                {char}
              </motion.span>
            </AnimatePresence>
          </span>
        );
      })}
    </strong>
  );
}
