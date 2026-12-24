import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { beats, SPRING_TACTILE, timing } from '../../lib/motion';

export function DrawCheck({ size = 15, animate = true }: { size?: number; animate?: boolean }) {
  const reduced = useReducedMotion();
  return (
    <svg aria-hidden width={size} height={size} viewBox="0 0 20 20" fill="none">
      <motion.path d="M3 10.5 8 15 17 5" stroke="currentColor" strokeWidth="2.5"
        strokeLinecap="round" strokeLinejoin="round"
        initial={reduced || !animate ? false : { pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={reduced ? { duration: 0 } : SPRING_TACTILE}/>
    </svg>
  );
}

// Local coordinates keep the feedback attached to the control even during a scroll.
const seeds = [
  [-47, -35, 25], [19, -58, -26], [55, -16, 60], [-36, 32, 40],
  [34, 29, -30], [-6, -42, 16], [61, -47, 52], [-65, 4, 73],
  [10, 44, 35], [-32, -65, -15], [76, 13, -62], [-60, -53, 52],
];

export function Bloom({ color, finish = false }: { color: string; finish?: boolean }) {
  const reduced = useReducedMotion();
  const [ended, end] = useState(false);
  if (reduced || ended) return null;
  const colors = [color, 'oklch(78% .13 86)', 'oklch(72% .13 158)', 'oklch(74% .14 35)'];
  return (
    <i aria-hidden className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
      <motion.i className="absolute inset-0 rounded-full border-2" style={{ borderColor: color }}
        initial={{ opacity: .65, scale: .94 }} animate={{ opacity: 0, scale: finish ? 2.2 : 1.85 }}
        transition={beats.ripple} onAnimationComplete={() => { if (!finish) end(true); }}/>
      {seeds.slice(0, finish ? seeds.length : 5).map(([x, y, angle], index) => (
        <motion.i key={index} className="absolute rounded-full"
          style={{ background: finish ? colors[index % colors.length] : color,
            width: finish ? 5 : 3, height: finish ? 10 : 6 }}
          initial={{ opacity: 0, rotate: angle, x: x * .18, y: y * .18 }}
          animate={{
            x: finish ? [x * .18, x, x * 1.3] : x * .55,
            y: finish ? [y * .18, y - 24, y + 30] : y * .55,
            rotate: finish ? angle + Math.sign(x) * 180 : angle,
            opacity: [0, 1, 0],
          }}
          transition={finish ? { ...beats.completion.opacity, duration: beats.reaction.duration + timing.reveal.duration }
            : beats.tap}
          onAnimationComplete={() => { if (finish && index === 0) end(true); }}/>
      ))}
    </i>
  );
}
