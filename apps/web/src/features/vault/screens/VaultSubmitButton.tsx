import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';
import { vaultEase, vaultMotion } from '../../../lib/motion';

export type VaultSubmitStatus = 'idle' | 'loading' | 'success';

/**
 * Tactile primary button for vault access screens (48px height, 14px radius).
 * Morphs cleanly between idle -> minimal linear spinner -> brief confirmation check.
 */
export function VaultSubmitButton({
  status = 'idle',
  idleLabel,
  loadingLabel,
  successLabel = 'Lista',
  disabled = false,
  type = 'submit',
  onClick,
}: {
  status?: VaultSubmitStatus;
  idleLabel: string;
  loadingLabel: string;
  successLabel?: string;
  disabled?: boolean;
  type?: 'submit' | 'button';
  onClick?: () => void;
}) {
  const reduce = useReducedMotion();
  const isBusy = status === 'loading' || status === 'success';

  return (
    <motion.button
      data-motion-control=""
      type={type}
      disabled={disabled || isBusy}
      aria-busy={status === 'loading'}
      onClick={onClick}
      whileTap={disabled || isBusy ? undefined : reduce ? { opacity: 0.85 } : { scale: 0.985 }}
      whileHover={disabled || isBusy ? undefined : { opacity: 0.93 }}
      transition={vaultMotion.spring}
      className="relative flex h-12 w-full cursor-pointer items-center justify-center overflow-hidden rounded-[14px] bg-[var(--accent)] px-5 text-[15px] font-medium text-[var(--accent-ink)] disabled:cursor-default disabled:opacity-75"
    >
      <AnimatePresence mode="popLayout" initial={false}>
        {status === 'loading' ? (
          <motion.span
            key="loading"
            initial={{ opacity: 0, y: reduce ? 0 : 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : -6 }}
            transition={{ duration: 0.16, ease: vaultEase }}
            className="inline-flex items-center gap-2.5"
          >
            <svg
              className="size-4 shrink-0"
              viewBox="0 0 20 20"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="10"
                cy="10"
                r="7.5"
                stroke="currentColor"
                strokeWidth="1.75"
                opacity="0.28"
              />
              <motion.circle
                cx="10"
                cy="10"
                r="7.5"
                stroke="currentColor"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeDasharray="16 32"
                style={{ transformOrigin: '10px 10px' }}
                animate={
                  reduce
                    ? { opacity: [0.5, 1, 0.5], transition: { duration: 1.2, repeat: Infinity } }
                    : { rotate: 360, transition: { duration: 0.85, repeat: Infinity, ease: 'linear' } }
                }
              />
            </svg>
            <span>{loadingLabel}</span>
          </motion.span>
        ) : status === 'success' ? (
          <motion.span
            key="success"
            initial={{ opacity: 0, scale: reduce ? 1 : 0.92 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: reduce ? 1 : 0.96 }}
            transition={{ duration: 0.18, ease: vaultEase }}
            className="inline-flex items-center gap-2"
          >
            <Check className="size-4" strokeWidth={2.2} aria-hidden="true" />
            <span>{successLabel}</span>
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{ opacity: 0, y: reduce ? 0 : 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduce ? 0 : -6 }}
            transition={{ duration: 0.16, ease: vaultEase }}
          >
            {idleLabel}
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}
