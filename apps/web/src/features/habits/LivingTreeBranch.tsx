import { AnimatePresence, motion } from 'motion/react';
import { SPRING_TACTILE, timing } from '../../lib/motion';
import { color } from './leaves';
import { LEAF_PATHS, type PlacedLeaf, type TreeBranch } from './tree-geometry';
import type { Habit } from './types';

interface Props {
  branch: TreeBranch;
  habit: Habit;
  bark: string;
  leaves: readonly PlacedLeaf[];
  isFlexing: boolean;
  selectedDate?: string;
  highlightDate?: string;
  highlightDelay: number;
  trembleDate: string | null;
  reduce: boolean;
  onLeafTap: (leaf: PlacedLeaf) => void;
}

export function LivingTreeBranch({
  branch,
  habit,
  bark,
  leaves,
  isFlexing,
  selectedDate,
  highlightDate,
  highlightDelay,
  trembleDate,
  reduce,
  onLeafTap,
}: Props) {
  const isBack = branch.layer === 'back';
  return (
    <motion.g
      style={{ transformOrigin: `${branch.pivotX}px ${branch.pivotY}px` }}
      animate={
        isFlexing && !reduce
          ? { rotate: [0, branch.flexDir * 3.4, -branch.flexDir * 0.9, 0] }
          : { rotate: 0 }
      }
      transition={SPRING_TACTILE}
    >
      <g
        className="tree-sway"
        style={{
          transformOrigin: `${branch.pivotX}px ${branch.pivotY}px`,
          ['--sway-deg' as string]: `${branch.swayDeg}deg`,
          ['--sway-dur' as string]: `${branch.swayDuration}s`,
          ['--sway-delay' as string]: `${branch.swayDelay}s`,
        }}
      >
        <path d={branch.path} fill={bark} />
        <g stroke={bark} fill="none" strokeWidth={isBack ? 1.9 : 2.2} strokeLinecap="round">
          {branch.twigs.map((d, idx) => (
            <path key={idx} d={d} />
          ))}
        </g>
        <g stroke={bark} strokeWidth={1.15}>
          {leaves.map((leaf) => (
            <path key={`stem-${leaf.date}`} d={leaf.stem} />
          ))}
        </g>
        <AnimatePresence initial={false}>
          {leaves.map((leaf) => {
            const isSelected = selectedDate === leaf.date;
            const isHighlighted = highlightDate === leaf.date;
            const isTrembling = trembleDate === leaf.date;
            const fill = color(habit, leaf.type);
            return (
              <g
                key={leaf.date}
                transform={leaf.transform}
                onClick={() => onLeafTap(leaf)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onLeafTap(leaf);
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label={`${new Date(leaf.date).toLocaleDateString('es')} ${leaf.type === 'full' ? 'Hoja completa' : 'Hoja mínima'}`}
                className="cursor-pointer focus:outline-none"
              >
                <motion.g
                  style={{ transformOrigin: '0px 2px' }}
                  initial={reduce ? false : { opacity: 0, scale: 0.7, rotate: -14 }}
                  animate={
                    reduce
                      ? { opacity: 1, scale: isSelected ? 1.12 : 1 }
                      : isTrembling
                        ? { opacity: 1, scale: isSelected ? 1.15 : 1.04, rotate: [0, -10, 8, -4, 0] }
                        : isHighlighted
                          ? { opacity: 1, scale: [0.7, 1.18, 1], rotate: [-14, 7, 0] }
                          : { opacity: isBack ? 0.9 : 1, scale: isSelected ? 1.16 : 1, rotate: 0 }
                  }
                  exit={{ opacity: 0, scale: 0.85, transition: timing.leave }}
                  transition={
                    isHighlighted
                      ? { duration: 0.42, delay: highlightDelay, ease: [0.22, 1, 0.36, 1] }
                      : SPRING_TACTILE
                  }
                >
                  <path
                    d={LEAF_PATHS[leaf.slot.variant]}
                    fill={fill}
                    stroke={isSelected ? 'var(--ink)' : 'none'}
                    strokeWidth={isSelected ? 1.7 : 0}
                  />
                  <path
                    d="M0 1 Q-2 -7 1 -20"
                    fill="none"
                    stroke="var(--bg-canvas)"
                    strokeWidth={1.1}
                    opacity={0.58}
                  />
                </motion.g>
              </g>
            );
          })}
        </AnimatePresence>
      </g>
    </motion.g>
  );
}
