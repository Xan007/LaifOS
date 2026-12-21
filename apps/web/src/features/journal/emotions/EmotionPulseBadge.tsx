import { getEmotionMotionProfile, type EmotionCadence } from '@laifos/core';
import { motion, useReducedMotion } from 'motion/react';

type BadgeSize = 'sm' | 'md' | 'lg';

interface EmotionPulseBadgeProps {
  emotion: string;
  size?: BadgeSize;
  animate?: boolean;
  className?: string;
}

const SIZES: Record<BadgeSize, { container: string; core: string; ring: string }> = {
  sm: { container: 'size-2.5', core: 'size-2', ring: 'size-2.5' },
  md: { container: 'size-5', core: 'size-2.5', ring: 'size-5' },
  lg: { container: 'size-7', core: 'size-3', ring: 'size-7' },
};

const PULSE_KEYFRAMES: Record<
  EmotionCadence,
  { scale: number[]; opacity: number[]; duration: number }
> = {
  slow: { scale: [1, 1.38, 1], opacity: [0.2, 0.52, 0.2], duration: 4.6 },
  tight: { scale: [1, 1.24, 1], opacity: [0.28, 0.64, 0.28], duration: 1.85 },
  open: { scale: [0.94, 1.46, 0.94], opacity: [0.18, 0.46, 0.18], duration: 3.4 },
  steady: { scale: [1, 1.18, 1], opacity: [0.2, 0.4, 0.2], duration: 3.8 },
};

/**
 * Analog matte OKLCH indicator animated solely with GPU `transform` and `opacity`.
 * Respects `prefers-reduced-motion` by falling back to a calm static orb.
 */
export function EmotionPulseBadge({
  emotion,
  size = 'md',
  animate = size !== 'sm',
  className = '',
}: EmotionPulseBadgeProps) {
  const reduced = useReducedMotion();
  const profile = getEmotionMotionProfile(emotion);
  const dims = SIZES[size];
  const pulse = PULSE_KEYFRAMES[profile.cadence];

  const coreColor = `light-dark(oklch(0.55 0.125 ${profile.hue}), oklch(0.75 0.115 ${profile.hue}))`;
  const ringColor = `light-dark(oklch(0.55 0.125 ${profile.hue} / 0.24), oklch(0.75 0.115 ${profile.hue} / 0.26))`;

  return (
    <span
      aria-hidden="true"
      className={`relative inline-grid shrink-0 place-items-center ${dims.container} ${className}`}
    >
      {animate && !reduced ? (
        <motion.span
          className={`col-start-1 row-start-1 rounded-full ${dims.ring}`}
          style={{ backgroundColor: ringColor, willChange: 'transform, opacity' }}
          animate={{ scale: pulse.scale, opacity: pulse.opacity }}
          transition={{ duration: pulse.duration, repeat: Infinity, ease: 'easeInOut' }}
        />
      ) : size !== 'sm' ? (
        <span
          className={`col-start-1 row-start-1 rounded-full ${dims.ring}`}
          style={{ backgroundColor: ringColor, opacity: 0.45 }}
        />
      ) : null}
      <span
        className={`col-start-1 row-start-1 rounded-full ${dims.core}`}
        style={{ backgroundColor: coreColor }}
      />
    </span>
  );
}
