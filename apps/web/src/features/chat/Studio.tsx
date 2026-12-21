import { timing } from '../../lib/motion';
import { motion, MotionConfig } from 'motion/react';

export function Studio() {
  return (
    <MotionConfig reducedMotion="user">
      {/* Entities shortcut inside Chat */}
      <div className="flex items-center gap-4 py-3">
        <motion.div
          animate={{ y: [0, -3, 0] }}
          transition={timing.idle}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--bg-inset)]"
        >
          <svg
            viewBox="0 0 64 64"
            className="h-8 w-8 text-[var(--accent)]"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          >
            <circle cx="32" cy="34" r="17" fill="currentColor" fillOpacity="0.14" />
            <circle cx="26" cy="31" r="2" fill="currentColor" />
            <circle cx="38" cy="31" r="2" fill="currentColor" />
            <path d="M27 40c2.5 2 7.5 2 10 0" />
          </svg>
        </motion.div>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-medium">Estudio de entidades</p>
          <p className="text-xs text-[var(--ink-soft)]">
            Vista previa. La edición de estados y GIFs aún no está disponible.
          </p>
        </div>
      </div>
    </MotionConfig>
  );
}
