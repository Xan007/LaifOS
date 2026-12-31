import { memo } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { BookOpen, Dumbbell, Home, Repeat } from 'lucide-react';
import { beats, springs } from '../../lib/motion';
import type { DockId } from './navigation';

export const DockIcon = memo(function DockIcon({ id, selected }: { id: DockId; selected: boolean }) {
  const reduced = useReducedMotion();
  const active = selected && !reduced;
  const glyph = { size: 21, strokeWidth: 1.9 };
  return (
    <motion.span
      aria-hidden
      className="dock-icon"
      initial={false}
      animate={active ? { y: [0, -2.5, 0], scale: [1, 1.12, 1] } : { y: 0, scale: 1 }}
      transition={active ? beats.select : springs.dock}
    >
      {id === 'today' && (
        <>
          <Home {...glyph} />
          <motion.span
            className="dock-door"
            initial={false}
            animate={{ scaleY: selected ? 1 : 0, opacity: selected ? 1 : 0 }}
            transition={springs.snappy}
          />
        </>
      )}
      {id === 'journal' && (
        <>
          <BookOpen {...glyph} />
          <motion.span
            className="dock-page"
            initial={false}
            animate={active ? { scaleX: [1, 0, -1], opacity: [0, 0.8, 0] } : { opacity: 0 }}
            transition={beats.select}
          />
        </>
      )}
      {id === 'habits' && (
        <motion.span initial={false} animate={{ rotate: active ? 180 : 0 }} transition={beats.slide}>
          <Repeat {...glyph} />
        </motion.span>
      )}
      {id === 'training' && <Dumbbell {...glyph} />}
      {id === 'plans' && (
        <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
          {[
            [3, 3],
            [14, 3],
            [3, 14],
            [14, 14],
          ].map(([x, y], i) => (
            <motion.rect
              key={i}
              x={x}
              y={y}
              rx="2"
              width="7"
              height="7"
              initial={false}
              animate={active ? { y: [0, -2, 0] } : { y: 0 }}
              transition={beats.detail(i)}
            />
          ))}
        </svg>
      )}
    </motion.span>
  );
});
