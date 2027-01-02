import { fruitMilestoneLeaves } from '@laifos/core';
import { Blossom, Fruit } from './Botany';
import { AnimatePresence, motion } from 'motion/react';
import { SPRING_GENTLE, SPRING_TACTILE, timing } from '../../lib/motion';
import { LeafArt } from './BotanicalArt';
import { TreeBurnEffect } from './TreeBurnEffect';
import type { useTreePaint } from './TreeFinish';
import { type PlacedLeaf, type TreeBlossom, type TreeBranchNode } from './treeGeometry';
import type { Habit } from './types';

export interface ArticulatedBranchProps {
  paint: ReturnType<typeof useTreePaint>;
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
  burningLeafDate?: string | null;
  reduce: boolean;
  registerBranch: (id: string, el: SVGGElement | null) => void;
  registerLeaf: (date: string, el: SVGGElement | null) => void;
  onLeafTap: (leaf: PlacedLeaf, anchor: Element) => void;
  onFruitInspect?: (fruitIndex: number | null) => void;
}

export function ArticulatedBranch({
  node, paint,
  habit,
  bark,
  leavesByBranch,
  blossomsByBranch,
  blossomColor,
  selectedDate,
  highlightDate,
  highlightDelay,
  trembleDate,
  burningLeafDate,
  reduce,
  registerBranch,
  registerLeaf,
  onLeafTap,
  onFruitInspect,
}: ArticulatedBranchProps) {
  const isBack = node.layer === 'back';
  const branchLeaves = leavesByBranch.get(node.id) ?? [];
  const branchBlossoms = paint.vitality === 'dormant' ? [] : (blossomsByBranch.get(node.id) ?? []);
  const leafScale =
    paint.vitality === 'vibrant' ? 1.12 : paint.vitality === 'autumn' ? 1.08 : 0.9;

  return (
    <motion.g
      data-branch-id={node.id}
      style={{ transformOrigin: `${node.pivotX}px ${node.pivotY}px` }}
      initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.72, rotate: node.flexDir * -8 }}
      animate={{ opacity: 1, scale: 1, rotate: 0 }}
      exit={{ opacity: 0, scale: 0.85, transition: timing.leave }}
      transition={reduce ? timing.quick : { ...SPRING_GENTLE, delay: node.depth === 2 ? 0.045 : 0 }}
    >
      <g ref={(el) => registerBranch(node.id, el)}>
      <g
        className="tree-sway"
        style={{
          transformOrigin: `${node.pivotX}px ${node.pivotY}px`,
          ['--sway-deg' as string]: `${node.swayDeg}deg`,
          ['--sway-dur' as string]: `${node.swayDuration}s`,
          ['--sway-delay' as string]: `${node.swayDelay}s`,
        }}
      >
        <path d={node.path} fill={paint.limb} className="tree-bark" />
        {paint.sprout && !isBack && node.highlightPath && (
          <path
            d={node.highlightPath}
            fill="none"
            stroke="var(--bg-canvas)"
            strokeWidth={node.depth === 1 ? 1.15 : 0.8}
            strokeLinecap="round"
            opacity={0.11}
          />
        )}

        <AnimatePresence initial={false}>
          {node.children.map((child) => (
            <ArticulatedBranch
              key={child.id}
              paint={paint}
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
              burningLeafDate={burningLeafDate}
              reduce={reduce}
              registerBranch={registerBranch}
              registerLeaf={registerLeaf}
              onLeafTap={onLeafTap}
              onFruitInspect={onFruitInspect}
            />
          ))}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {branchBlossoms.map((b) => (
            <motion.g
              key={b.id}
              style={{ transformOrigin: `${b.x}px ${b.y}px` }}
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8, transition: timing.leave }}
              transition={reduce ? timing.quick : SPRING_GENTLE}
            >
              <Blossom x={b.x} y={b.y} color={blossomColor} />
            </motion.g>
          ))}
        </AnimatePresence>

        {branchLeaves.length > 0 && (
          <g stroke={paint.wood} opacity={paint.sprout ? 1 : .55} strokeWidth={paint.sprout ? 1.25 : .65} strokeLinecap="round" fill="none">
            {branchLeaves.map((leaf) => (
              <path key={`petiole-${leaf.date}`} d={leaf.slot.petiolePath} />
            ))}
          </g>
        )}

        <AnimatePresence initial={false}>
          {branchLeaves.map((leaf) => {
            const isBurning = burningLeafDate === leaf.date;
            if (isBurning) {
              return (
                <g key={leaf.date} transform={leaf.transform} data-burning-leaf={leaf.date}>
                  <g transform={`scale(${leafScale})`}>
                    <TreeBurnEffect paint={paint} leaf={leaf} reduce={reduce} />
                  </g>
                </g>
              );
            }
            const description = `Hoja ${leaf.ordinal}, ${leaf.type === 'full' ? 'completa' : 'mínima'}, ${new Date(leaf.date).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' })}${leaf.latest ? ', la más reciente' : ''}`;
            const isSelected = selectedDate === leaf.date;
            const isHighlighted = highlightDate === leaf.date;
            const isTrembling = trembleDate === leaf.date;
            return (
              <g key={leaf.date} ref={(el) => registerLeaf(leaf.date, el)} data-leaf-date={leaf.date}>
                <g
                  transform={leaf.transform}
                  onClick={e => onLeafTap(leaf, e.currentTarget)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onLeafTap(leaf, e.currentTarget);
                    }
                  }}
                  role="button"
                  tabIndex={0}
                  aria-label={description}
                  className="canopy-leaf cursor-pointer focus-visible:outline-2"
                >
                  <title>{description}</title>
                  <ellipse cy="-9" rx="10" ry="11" fill="transparent"/>
                  <motion.g
                    style={{ transformOrigin: '0px 2px' }}
                    initial={reduce ? false : { opacity: 0, scale: 0, rotate: -14 }}
                    animate={
                      reduce
                        ? { opacity: 1, scale: isSelected ? leafScale * 1.12 : leafScale }
                        : isTrembling
                          ? { opacity: 1, scale: isSelected ? leafScale * 1.15 : leafScale * 1.04, rotate: [0, -10, 8, -4, 0] }
                          : isHighlighted
                            ? { opacity: 1, scale: [0, leafScale * 1.08, leafScale], rotate: [-14, 7, 0] }
                            : { opacity: 1, scale: isSelected ? leafScale * 1.14 : leafScale, rotate: 0 }
                    }
                    exit={{ opacity: 0, scale: 0.85, transition: timing.leave }}
                    transition={
                      isHighlighted
                        ? { duration: 0.58, delay: highlightDelay, ease: [0.22, 1, 0.36, 1] }
                        : SPRING_TACTILE
                    }
                  >
                    <LeafArt paint={paint} leaf={leaf}/>
                  </motion.g>
                </g>
              </g>
            );
          })}
        </AnimatePresence>

        <AnimatePresence initial={false}>
          {branchLeaves.filter((leaf) => leaf.fruit && paint.vitality !== 'dormant').map((leaf) => {
            const idx = leaf.fruitIndex ?? 0;
            const label = `Fruto ${idx + 1}, hito de ${fruitMilestoneLeaves(idx)} hojas`;
            return (
              <motion.g
                key={`fruit-${leaf.date}`}
                style={{ transformOrigin: `${leaf.slot.anchorX}px ${leaf.slot.anchorY}px` }}
                initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.72 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8, transition: timing.leave }}
                transition={reduce ? timing.quick : SPRING_GENTLE}
              >
                <Fruit
                  x={leaf.slot.anchorX}
                  y={leaf.slot.anchorY}
                  color={paint.fruit}
                  bark={bark}
                  label={label}
                  onTap={onFruitInspect ? () => onFruitInspect(idx) : undefined}
                  onHover={onFruitInspect ? (active) => onFruitInspect(active ? idx : null) : undefined}
                />
              </motion.g>
            );
          })}
        </AnimatePresence>
      </g>
      </g>
    </motion.g>
  );
}
