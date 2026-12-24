import { motion, useReducedMotion } from 'motion/react';
import { SPRING_TACTILE } from '../../lib/motion';

export function TactileCheck({
  checked,
  size = 18,
  className = '',
  pulse = true,
}: {
  checked: boolean;
  size?: number;
  className?: string;
  pulse?: boolean;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      initial={false}
      animate={pulse && checked && !reduced ? { scale: [0.92, 1.08, 1] } : { scale: 1 }}
      transition={reduced ? { duration: 0 } : SPRING_TACTILE}
      className={`inline-flex shrink-0 items-center justify-center rounded-full ${className}`}
    >
      <svg viewBox="0 0 20 20" width={size} height={size} fill="none">
        <motion.path
          d="M4.5 10.5l3.5 3.5 7.5-8"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={false}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={reduced ? { duration: 0 } : SPRING_TACTILE}
        />
      </svg>
    </motion.span>
  );
}
