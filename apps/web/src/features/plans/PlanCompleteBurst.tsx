import { motion, useReducedMotion } from 'motion/react';

const MOTES = [
  { x: -110, y: -56, r: -28, s: 1.0, delay: 0.02, shape: 'pill' },
  { x: -72, y: -88, r: 22, s: 0.85, delay: 0.05, shape: 'dot' },
  { x: -24, y: -96, r: -14, s: 0.95, delay: 0.01, shape: 'pill' },
  { x: 32, y: -92, r: 34, s: 0.9, delay: 0.04, shape: 'dot' },
  { x: 84, y: -76, r: -24, s: 1.05, delay: 0.03, shape: 'pill' },
  { x: 116, y: -42, r: 18, s: 0.8, delay: 0.06, shape: 'dot' },
  { x: -92, y: -18, r: 42, s: 0.85, delay: 0.07, shape: 'dot' },
  { x: 96, y: -12, r: -36, s: 0.9, delay: 0.05, shape: 'pill' },
] as const;

export function PlanCompleteBurst({ triggerKey }: { triggerKey: number }) {
  const reduced = useReducedMotion();
  if (reduced) return null;

  return (
    <span
      key={triggerKey}
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-8 z-10 flex justify-center overflow-visible"
    >
      {MOTES.map((m, i) => (
        <motion.span
          key={i}
          initial={{ x: 0, y: 0, opacity: 0, scale: 0.5, rotate: 0 }}
          animate={{
            x: m.x,
            y: m.y,
            opacity: [0, 0.95, 0],
            scale: [0.5, m.s, 0.6],
            rotate: m.r,
          }}
          transition={{
            duration: 0.78,
            delay: m.delay,
            ease: [0.23, 1, 0.32, 1],
          }}
          className="absolute"
          style={{
            width: m.shape === 'pill' ? 10 : 6,
            height: m.shape === 'pill' ? 4 : 6,
            borderRadius: 999,
            background: i % 2 === 0 ? 'var(--accent)' : 'oklch(0.86 0.12 86)',
          }}
        />
      ))}
    </span>
  );
}
