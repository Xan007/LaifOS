import { memo, useMemo } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { HabitGeneration } from '@laifos/core';
import { EASE_EDITORIAL } from '../../lib/motion';
import { Crown } from './Crown';
import type { TreeVitality } from './leaves';
import { useTreePaint } from './TreeFinish';
import { buildTreeSkeleton } from './treeGeometry';

interface SlotLayout {
  x: number;
  y: number;
  scale: number;
  opacity: number;
  delay: number;
}

const LAYOUTS: Record<number, readonly SlotLayout[]> = {
  1: [{ x: 92, y: 247, scale: 0.48, opacity: 0.34, delay: 0.4 }],
  2: [
    { x: 82, y: 247, scale: 0.48, opacity: 0.34, delay: 0.3 },
    { x: 278, y: 248, scale: 0.45, opacity: 0.31, delay: 1.5 },
  ],
  3: [
    { x: 128, y: 244, scale: 0.36, opacity: 0.22, delay: 2.1 },
    { x: 78, y: 248, scale: 0.48, opacity: 0.34, delay: 0.3 },
    { x: 280, y: 249, scale: 0.45, opacity: 0.31, delay: 1.4 },
  ],
  4: [
    { x: 124, y: 244, scale: 0.36, opacity: 0.22, delay: 2.1 },
    { x: 236, y: 244, scale: 0.35, opacity: 0.21, delay: 0.9 },
    { x: 74, y: 248, scale: 0.48, opacity: 0.34, delay: 0.3 },
    { x: 284, y: 249, scale: 0.45, opacity: 0.31, delay: 1.5 },
  ],
};

const GroveMember = memo(function GroveMember({
  generation,
  slot,
  vitality,
  reduce,
}: {
  generation: HabitGeneration;
  slot: SlotLayout;
  vitality: TreeVitality;
  reduce: boolean;
}) {
  const count = Math.max(30, generation.leafCount);
  const skeleton = useMemo(
    () => buildTreeSkeleton(`grove-${generation.id}`, count, false, generation.species),
    [generation.id, count, generation.species],
  );
  const paint = useTreePaint(
    {
      id: `grove-${generation.id}`,
      species: generation.species,
      fullLeafHue: generation.fullLeafHue,
      minimalLeafHue: generation.minimalLeafHue,
    },
    vitality === 'dormant' ? 'dormant' : 'vibrant',
    count,
  );
  const targetOpacity = vitality === 'dormant' ? slot.opacity * 0.65 : slot.opacity;

  return (
    <motion.g
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 4 }}
      animate={{ opacity: targetOpacity, scale: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.48, ease: EASE_EDITORIAL }}
      style={{ transformOrigin: `${slot.x}px ${slot.y}px` }}
    >
      <g transform={`translate(${slot.x} ${slot.y}) scale(${slot.scale}) translate(-180 -245)`}>
        <g
          className="tree-sway"
          style={{
            transformOrigin: '180px 245px',
            ['--sway-deg' as string]: '0.32deg',
            ['--sway-dur' as string]: '9.6s',
            ['--sway-delay' as string]: `${slot.delay}s`,
          }}
        >
          <Crown paint={paint} skeleton={skeleton} count={count} miniature />
          <path d={skeleton.trunk.path} fill={paint.wood} opacity={0.86} />
        </g>
      </g>
    </motion.g>
  );
});

export function GroveBackdrop({
  generations,
  vitality,
  reduce,
}: {
  generations: readonly HabitGeneration[];
  vitality: TreeVitality;
  reduce: boolean;
}) {
  const visible = generations.slice(-4);
  if (!visible.length) return null;
  const slots = LAYOUTS[visible.length] ?? LAYOUTS[4];

  return (
    <g aria-hidden="true" pointerEvents="none" data-grove-count={visible.length}>
      <AnimatePresence initial={false}>
        {visible.map((gen, idx) => (
          <GroveMember
            key={gen.id}
            generation={gen}
            slot={slots[idx]}
            vitality={vitality}
            reduce={reduce}
          />
        ))}
      </AnimatePresence>
    </g>
  );
}
