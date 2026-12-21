import { useEffect, useRef } from 'react';
import { motion, useAnimate, useReducedMotion } from 'motion/react';
import { vaultEase, vaultMotion } from '../../../lib/motion';

export type VaultEmblemState = 'idle' | 'typing' | 'verifying' | 'unlocked' | 'error' | 'sealed';

/**
 * Analog matte SVG vault seal (~72x72px).
 * Zero-Knowledge invariant: typing impulses use a fixed transient detent kick
 * that springs back to rest, never encoding password characters or length in the DOM.
 */
export function VaultEmblem({
  state,
  typePulse = 0,
  errorKey = 0,
}: {
  state: VaultEmblemState;
  typePulse?: number;
  errorKey?: number;
}) {
  const reduce = useReducedMotion();
  const [dialRef, animateDial] = useAnimate();
  const lastPulseRef = useRef(typePulse);
  const lastErrorRef = useRef(errorKey);

  // Tactile mechanical dial kick on each keystroke (always returns to 0 deg).
  useEffect(() => {
    if (typePulse === lastPulseRef.current) return;
    lastPulseRef.current = typePulse;
    if (reduce || state === 'verifying' || state === 'unlocked' || !dialRef.current) return;
    void animateDial(
      dialRef.current,
      { rotate: [0, 14, 0] },
      { duration: 0.24, times: [0, 0.36, 1], ease: vaultEase },
    );
  }, [typePulse, state, reduce, animateDial, dialRef]);

  // Synchronized damped horizontal shake when verification fails.
  const isError = state === 'error';
  const isVerifying = state === 'verifying';
  const isUnlocked = state === 'unlocked';
  const isSealed = state === 'sealed';
  const isTyping = state === 'typing';

  const ringStroke = isError
    ? 'var(--danger)'
    : isUnlocked
      ? 'var(--accent)'
      : isSealed
        ? 'var(--ink)'
        : isTyping || isVerifying
          ? 'var(--accent)'
          : 'var(--ink-faint)';

  const coreFill = isError
    ? 'var(--danger)'
    : isUnlocked || isVerifying
      ? 'var(--accent)'
      : isTyping
        ? 'var(--ink)'
        : isSealed
          ? 'var(--ink-soft)'
          : 'var(--ink-soft)';

  // Avoid re-playing mount shake on zero errorKey.
  const shouldShake = errorKey > 0 && errorKey !== lastErrorRef.current;
  useEffect(() => {
    if (errorKey > 0) lastErrorRef.current = errorKey;
  }, [errorKey]);

  return (
    <motion.div
      layoutId={reduce ? undefined : "laifos-vault-emblem"}
      className="relative mx-auto grid size-[72px] place-items-center select-none"
      aria-hidden="true"
      animate={
        isError && !reduce
          ? { x: vaultMotion.shake.x, transition: vaultMotion.shake.transition }
          : shouldShake && !reduce
            ? { x: vaultMotion.shake.x, transition: vaultMotion.shake.transition }
            : isUnlocked
              ? { scale: 1.04, opacity: 0.92, transition: vaultMotion.open }
              : isIdleBreathing(state, Boolean(reduce))
      }
    >
      {/* Expanding halo ring on successful unlock */}
      <motion.span
        className="pointer-events-none absolute inset-0 rounded-full border"
        style={{ borderColor: 'var(--accent)' }}
        initial={false}
        animate={
          isUnlocked && !reduce
            ? { scale: [1, 1.48], opacity: [0.5, 0], transition: { duration: 0.42, ease: vaultEase } }
            : { scale: 1, opacity: 0, transition: { duration: 0.16 } }
        }
      />

      <svg
        viewBox="0 0 72 72"
        className="size-[72px] overflow-visible"
        fill="none"
      >
        {/* Sealed state: quiet outer double contour */}
        <motion.circle
          cx="36"
          cy="36"
          r="33"
          stroke="var(--ink-soft)"
          strokeWidth="1"
          strokeDasharray="2 3"
          initial={false}
          animate={{
            opacity: isSealed ? 0.65 : 0,
            scale: isSealed ? 1 : 0.94,
          }}
          style={{ transformOrigin: '36px 36px' }}
          transition={{ duration: 0.22, ease: vaultEase }}
        />

        {/* Soft recessed matte disc */}
        <circle
          cx="36"
          cy="36"
          r="29"
          fill="var(--bg-elevated)"
          stroke="var(--line)"
          strokeWidth="1"
        />

        {/* Outer mechanical dial ring with 4 fine index ticks */}
        <motion.g
          ref={dialRef}
          style={{ transformOrigin: '36px 36px' }}
          animate={
            isVerifying && !reduce
              ? {
                  rotate: 360,
                  transition: { duration: 2.2, repeat: Infinity, ease: 'linear' },
                }
              : isUnlocked
                ? { rotate: 45, transition: vaultMotion.open }
                : undefined
          }
        >
          <motion.circle
            cx="36"
            cy="36"
            r="24"
            strokeWidth="1.25"
            strokeLinecap="round"
            animate={{
              stroke: ringStroke,
              opacity: isTyping || isVerifying || isUnlocked || isError || isSealed ? 0.85 : 0.42,
            }}
            strokeDasharray={isSealed ? '150.8' : isVerifying ? '40 12 24 12' : '116 34.8'}
            transition={{ duration: 0.24, ease: vaultEase }}
          />
          <g stroke="var(--ink-faint)" strokeWidth="1.15" strokeLinecap="round" opacity="0.7">
            <line x1="36" y1="8.5" x2="36" y2="11.5" />
            <line x1="63.5" y1="36" x2="60.5" y2="36" />
            <line x1="36" y1="63.5" x2="36" y2="60.5" />
            <line x1="8.5" y1="36" x2="11.5" y2="36" />
          </g>
        </motion.g>

        {/* Inner concentric alignment ring */}
        <motion.g
          style={{ transformOrigin: '36px 36px' }}
          animate={
            isVerifying && !reduce
              ? {
                  rotate: -360,
                  transition: { duration: 3.1, repeat: Infinity, ease: 'linear' },
                }
              : isUnlocked
                ? { rotate: -30, scale: 1.08, transition: vaultMotion.open }
                : { rotate: 0, scale: 1, transition: vaultMotion.spring }
          }
        >
          <motion.circle
            cx="36"
            cy="36"
            r="15.5"
            strokeWidth="1.15"
            animate={{
              stroke: isError
                ? 'var(--danger)'
                : isSealed
                  ? 'var(--ink-soft)'
                  : 'var(--line)',
              opacity: isSealed ? 0.9 : 1,
            }}
            transition={{ duration: 0.2, ease: vaultEase }}
          />
          <motion.line
            x1="36"
            y1="17.5"
            x2="36"
            y2="21.5"
            strokeWidth="1.4"
            strokeLinecap="round"
            animate={{
              stroke: ringStroke,
              opacity: isUnlocked ? 0.2 : 0.85,
            }}
            transition={{ duration: 0.2 }}
          />
        </motion.g>

        {/* Organic matte latch / core */}
        <motion.g
          style={{ transformOrigin: '36px 36px' }}
          animate={
            isUnlocked
              ? { y: -2.2, scale: 0.92, transition: vaultMotion.open }
              : isTyping
                ? { scale: 1.1, transition: vaultMotion.spring }
                : isSealed
                  ? { scale: 0.96, transition: vaultMotion.spring }
                  : { y: 0, scale: 1, transition: vaultMotion.spring }
          }
        >
          {/* Shackle arc */}
          <motion.path
            d="M31.2 33.5V30.5C31.2 27.85 33.35 25.7 36 25.7C38.65 25.7 40.8 27.85 40.8 30.5V33.5"
            strokeWidth="1.7"
            strokeLinecap="round"
            animate={{
              stroke: coreFill,
              y: isUnlocked && !reduce ? -3.2 : 0,
              rotate: isUnlocked && !reduce ? -14 : 0,
            }}
            style={{ transformOrigin: '31.2px 33.5px' }}
            transition={vaultMotion.open}
          />
          {/* Rounded solid matte lock body */}
          <motion.rect
            x="28.5"
            y="33.2"
            width="15"
            height="12"
            rx="4.2"
            animate={{
              fill: coreFill,
              opacity: isError ? 0.92 : isTyping || isVerifying || isUnlocked ? 0.95 : 0.78,
            }}
            transition={{ duration: 0.2, ease: vaultEase }}
          />
          {/* Subtle keyhole dot */}
          <circle cx="36" cy="39.2" r="1.65" fill="var(--bg-elevated)" opacity="0.92" />
        </motion.g>
      </svg>
    </motion.div>
  );
}

function isIdleBreathing(state: VaultEmblemState, reduce: boolean) {
  if (state === 'idle' && !reduce) {
    return {
      scale: [1, 1.025, 1],
      transition: { duration: 4.8, repeat: Infinity, ease: 'easeInOut' as const },
    };
  }
  return { scale: 1, x: 0, opacity: 1, transition: { duration: 0.2, ease: vaultEase } };
}
