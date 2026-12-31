import { motion } from 'motion/react';
import { beats } from '../../lib/motion';

// Clip each pass in the direction of the pen, keeping the original curve and round caps.
const passes = [
  'M6 17 Q25 0 21 8',
  'M21 8 L6 28',
  'M6 28 Q5 31 33 7',
  'M33 7 Q36 5 9 39',
  'M9 39 Q8 43 41 12',
  'M41 12 Q44 10 20 41',
  'M20 41 Q19 44 41 24',
  'M41 24 L33 40',
];

export function InkHint({ ink }: { ink: string }) {
  return (
    <svg className="pl-ink-hint" aria-hidden viewBox="0 0 48 48" fill="none">
      <path d={passes.join(' ')} stroke={ink} strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function InkStroke({ ink, reduced }: { ink: string; reduced: boolean }) {
  return (
    <svg viewBox="0 0 48 48" stroke={ink} strokeWidth="6" strokeLinecap="round" fill="none" aria-hidden>
      {reduced ? <path d={passes.join(' ')} /> : passes.map((d, index) => (
        <motion.path
          key={d}
          d={d}
          initial={
            { clipPath: index % 2 ? 'inset(0% 0% 100% 0%)' : 'inset(100% 0% 0% 0%)' }
          }
          animate={{ clipPath: 'inset(0% 0% 0% 0%)' }}
          transition={beats.ink(index)}
        />
      ))}
    </svg>
  );
}
