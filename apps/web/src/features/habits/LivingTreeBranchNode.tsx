import { AnimatePresence, motion } from 'motion/react';
import { SPRING_TACTILE, timing } from '../../lib/motion';
import { color } from './leaves';
import { LEAF_PATHS, type PlacedLeaf, type TreeBlossom, type TreeBranchNode } from './treeGeometry';
import type { Habit } from './types';

export interface ArticulatedBranchProps {
  node: TreeBranchNode;
  habit: Habit;
  bark: string;
  leavesByBranch: ReadonlyMap<string, PlacedLeaf[]>;
  blossomsByBranch: ReadonlyMap<string, TreeBlossom[]>;
  blossomColor: string;
  selectedDate?: string;
  highlightDate?: string;
  highlightDelay: number;
  trembleDate: string | null;
  reduce: boolean;
  registerBranch: (id: string, el: SVGGElement | null) => void;
  registerLeaf: (date: string, el: SVGGElement | null) => void;
  onLeafTap: (leaf: PlacedLeaf) => void;
}

export function ArticulatedBranch({
  node,
  habit,
  bark,
  leavesByBranch,
  blossomsByBranch,
  blossomColor,
  selectedDate,
  highlightDate,
  highlightDelay,
  trembleDate,
  reduce,
  registerBranch,
  registerLeaf,
  onLeafTap,
}: ArticulatedBranchProps) {
  const isBack = node.layer === 'back';
  const branchLeaves = leavesByBranch.get(node.id) ?? [];
  const branchBlossoms = blossomsByBranch.get(node.id) ?? [];

  return (
    <g ref={(el) => registerBranch(node.id, el)} data-branch-id={node.id}>
      <g
        className="tree-sway"
        style={{
          transformOrigin: `${node.pivotX}px ${node.pivotY}px`,
          ['--sway-deg' as string]: `${node.swayDeg}deg`,
          ['--sway-dur' as string]: `${node.swayDuration}s`,
          ['--sway-delay' as string]: `${node.swayDelay}s`,
        }}
      >
        <path d={node.path} fill={bark} />
        {node.highlightPath && (
          <path
            d={node.highlightPath}
            fill="none"
            stroke="var(--bg-canvas)"
            strokeWidth={node.depth === 1 ? 1.15 : 0.8}
            strokeLinecap="round"
            opacity={isBack ? 0.1 : 0.17}
          />
        )}

        {node.children.map((child) => (
          <ArticulatedBranch
            key={child.id}
            node={child}
            habit={habit}
            bark={bark}
            leavesByBranch={leavesByBranch}
            blossomsByBranch={blossomsByBranch}
            blossomColor={blossomColor}
            selectedDate={selectedDate}
            highlightDate={highlightDate}
            highlightDelay={highlightDelay}
            trembleDate={trembleDate}
            reduce={reduce}
            registerBranch={registerBranch}
            registerLeaf={registerLeaf}
            onLeafTap={onLeafTap}
          />
        ))}

        {branchBlossoms.map((b) => (
          <g key={b.id} aria-hidden="true">
            <circle cx={b.x} cy={b.y} r={3.5} fill={blossomColor} opacity={0.28} />
            <circle cx={b.x} cy={b.y} r={1.85} fill={blossomColor} opacity={0.9} />
          </g>
        ))}

        {branchLeaves.length > 0 && (
          <g stroke={bark} strokeWidth={1.25} strokeLinecap="round" fill="none">
            {branchLeaves.map((leaf) => (
              <path key={`petiole-${leaf.date}`} d={leaf.slot.petiolePath} />
            ))}
          </g>
        )}

        <AnimatePresence initial={false}>
          {branchLeaves.map((leaf) => {
            const isSelected = selectedDate === leaf.date;
            const isHighlighted = highlightDate === leaf.date;
            const isTrembling = trembleDate === leaf.date;
            const fill = color(habit, leaf.type);
            return (
              <g key={leaf.date} ref={(el) => registerLeaf(leaf.date, el)} data-leaf-date={leaf.date}>
                <g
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
                            : { opacity: isBack ? 0.92 : 1, scale: isSelected ? 1.16 : 1, rotate: 0 }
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
                      strokeWidth={isSelected ? 1.65 : 0}
                    />
                    <path
                      d="M0 1 Q-1.6 -7.5 0.9 -20"
                      fill="none"
                      stroke="var(--bg-canvas)"
                      strokeWidth={1.05}
                      strokeLinecap="round"
                      opacity={0.54}
                    />
                  </motion.g>
                </g>
              </g>
            );
          })}
        </AnimatePresence>
      </g>
    </g>
  );
}
