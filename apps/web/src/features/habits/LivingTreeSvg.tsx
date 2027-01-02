import { useTreePaint } from './TreeFinish';
import { Crown } from './Crown';
import { BotanicalArt, Bud } from './BotanicalArt';
import { GroveBackdrop } from './GroveBackdrop';
import { LivingSoil } from './LivingSoil';
import { blade } from './species';
import { useMemo, useRef, type RefObject } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { HabitGeneration } from '@laifos/core';
import { EASE_EDITORIAL, SPRING_GENTLE } from '../../lib/motion';
import { color, type TreeVitality } from './leaves';
import { ArticulatedBranch } from './LivingTreeBranchNode';
import {
  TreeAtmosphere,
  TreePlantingOverlay,
  TreeRootsLayer,
} from './LivingTreeEffects';
import type {
  DrawnRoot,
  PlacedLeaf,
  TreeBlossom,
  TreeSkeleton,
  TreeSlot,
  TreeStageInfo,
} from './treeGeometry';
import { useTreePointerPhysics } from './useTreePointerPhysics';
import type { FlyingLeafState } from './useLeafPlanting';
import type { Habit } from './types';

export interface LivingTreeSvgProps {
  svgRef: RefObject<SVGSVGElement | null>;
  habit: Habit;
  skeleton: TreeSkeleton;
  foliage: readonly PlacedLeaf[];
  activeLeafCount: number;
  generations: readonly HabitGeneration[];
  generationNumber: number;
  soilLevel: number;
  stage: TreeStageInfo;
  vitality: TreeVitality;
  drawnRoots: readonly DrawnRoot[];
  hasRoots: boolean;
  viewBox: string;
  selectedDate?: string;
  highlightDate?: string;
  highlightDelay: number;
  trembleDate: string | null;
  burningLeafDate?: string | null;
  selectedRootId?: string;
  onSelectRoot?: (id: string) => void;
  rootPulseKey?: number;
  growthPulseKey?: number;
  planting: { date: string; kind: 'full' | 'minimal' } | null;
  availableBuds: readonly TreeSlot[];
  magnetBudId: string | null;
  flying: FlyingLeafState | null;
  flexTrigger: { branchId: string; dir: 1 | -1; token: number } | null;
  reduce: boolean;
  paused: boolean;
  onLeafTap: (leaf: PlacedLeaf, anchor: Element) => void;
  onFruitInspect?: (fruitIndex: number | null) => void;
  onSelectBud: (slot: TreeSlot, pointer?: { x: number; y: number }) => void;
}

export function LivingTreeSvg(props: LivingTreeSvgProps) {
  const {
    svgRef,
    habit,
    skeleton,
    foliage,
    activeLeafCount,
    generations,
    generationNumber,
    soilLevel,
    stage,
    vitality,
    drawnRoots,
    hasRoots,
    viewBox,
    selectedDate,
    highlightDate,
    highlightDelay,
    trembleDate,
    burningLeafDate,
    selectedRootId,
    onSelectRoot,
    rootPulseKey,
    growthPulseKey,
    planting,
    availableBuds,
    magnetBudId,
    flying,
    flexTrigger,
    reduce,
    paused,
    onLeafTap,
    onFruitInspect,
    onSelectBud,
  } = props;

  const { registerBranch, registerLeaf, svgPointerHandlers } = useTreePointerPhysics({
    svgRef,
    skeleton,
    foliage,
    flexTrigger,
    reduce,
    paused,
    disabled: Boolean(planting),
  });

  const leavesByBranch = useMemo(() => {
    const map = new Map<string, PlacedLeaf[]>();
    for (const leaf of foliage) {
      const list = map.get(leaf.slot.branchId) ?? [];
      list.push(leaf);
      map.set(leaf.slot.branchId, list);
    }
    return map;
  }, [foliage]);

  const blossomsByBranch = useMemo(() => {
    const map = new Map<string, TreeBlossom[]>();
    for (const b of skeleton.blossoms.slice(0, stage.blossomCount)) {
      const list = map.get(b.branchId) ?? [];
      list.push(b);
      map.set(b.branchId, list);
    }
    return map;
  }, [stage.blossomCount, skeleton.blossoms]);

  const paint = useTreePaint(habit, vitality, activeLeafCount);
  const frontBark = paint.bark;
  const backLimbs = skeleton.trunk.children.filter((b) => b.layer === 'back');
  const frontLimbs = skeleton.trunk.children.filter((b) => b.layer === 'front');
  const visualIdentity = `${paint.kind}-${generationNumber}`;
  const prevIdentityRef = useRef(visualIdentity);
  const treeSwitched = prevIdentityRef.current !== visualIdentity;
  prevIdentityRef.current = visualIdentity;

  return (
    <svg
      data-no-swipe="true"
      ref={svgRef}
      viewBox={viewBox}
      style={{ touchAction: planting ? 'none' : 'pan-y' }}
      {...svgPointerHandlers}
      className={`mx-auto w-full select-none ${hasRoots ? 'h-76 sm:h-88' : 'h-64 sm:h-80'}`}
      role="group"
      aria-label={`Árbol con ${activeLeafCount} ${activeLeafCount === 1 ? 'hoja' : 'hojas'} y ${drawnRoots.length} ${drawnRoots.length === 1 ? 'raíz' : 'raíces'}`}
    >
      <TreeAtmosphere
        stage={stage}
        auraColor={paint.auraColor}
        vitality={vitality}
      />

      <GroveBackdrop generations={generations} vitality={vitality} reduce={reduce} />

      <BotanicalArt paint={paint} trunk={skeleton.trunk}/>
      {!!rootPulseKey && !reduce && <circle key={rootPulseKey} className="tree-down" cx="180" cy="222" r="7" fill="oklch(74% .12 62)"/>}
      {hasRoots && (
        <TreeRootsLayer sprout={paint.sprout}
          drawnRoots={drawnRoots}
          selectedRootId={selectedRootId}
          onSelectRoot={onSelectRoot}
          workingColor={paint.full}
          rootPulseKey={rootPulseKey}
          reduce={reduce}
        />
      )}

      <g ref={(el) => registerBranch(skeleton.trunk.id, el)} data-branch-id={skeleton.trunk.id}>
        <g
          className="tree-sway"
          style={{
            transformOrigin: `${skeleton.trunk.pivotX}px ${skeleton.trunk.pivotY}px`,
            ['--sway-deg' as string]: `${skeleton.trunk.swayDeg}deg`,
            ['--sway-dur' as string]: `${skeleton.trunk.swayDuration}s`,
            ['--sway-delay' as string]: '0s',
          }}
        >
          <motion.g
            key={visualIdentity}
            style={{ transformOrigin: '180px 245px' }}
            initial={
              treeSwitched
                ? reduce
                  ? { opacity: 0.3 }
                  : { opacity: 0.25, scale: 0.94, y: 5 }
                : false
            }
            animate={
              growthPulseKey && !reduce
                ? { opacity: 1, scale: 1, y: 0, scaleY: [1, 1.035, 1], scaleX: [1, 0.985, 1] }
                : { opacity: 1, scale: 1, y: 0 }
            }
            transition={
              growthPulseKey && !reduce
                ? { duration: 0.52, ease: EASE_EDITORIAL }
                : SPRING_GENTLE
            }
          >
            {!paint.sprout && <Crown skeleton={skeleton} count={activeLeafCount} paint={paint}/>}
            <AnimatePresence initial={false}>
              {backLimbs.map((limb) => (
                <ArticulatedBranch
                  key={limb.id}
                  paint={paint}
                  node={limb}
                  habit={habit}
                  bark={paint.bark}
                  leavesByBranch={leavesByBranch}
                  blossomsByBranch={blossomsByBranch}
                  blossomColor={paint.blossom}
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

            <g aria-hidden="true" opacity={vitality === 'dormant' ? 0.82 : 1}>
              <path d={skeleton.trunk.path} fill={paint.sprout ? frontBark : paint.limb} className="tree-bark" />
              <path
                d={skeleton.trunk.highlightPath}
                fill="none"
                stroke="oklch(81% .1 70)"
                strokeWidth={1.6}
                strokeLinecap="round"
                opacity={0.32}
              />
            </g>

            <AnimatePresence initial={false}>
              {frontLimbs.map((limb) => (
                <ArticulatedBranch
                  key={limb.id}
                  paint={paint}
                  node={limb}
                  habit={habit}
                  bark={frontBark}
                  leavesByBranch={leavesByBranch}
                  blossomsByBranch={blossomsByBranch}
                  blossomColor={paint.blossom}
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
            {paint.sprout && <Bud paint={paint} trunk={skeleton.trunk}/>}
          </motion.g>
        </g>
      </g>

      <LivingSoil level={soilLevel} seed={habit.id || 'default'} paint={paint} />

      {(planting || flying) && (
        <TreePlantingOverlay
          availableBuds={planting ? availableBuds : []}
          magnetBudId={magnetBudId}
          budColor={planting ? color(habit, planting.kind) : paint.full}
          flying={flying}
          flyingColor={flying ? color(habit, flying.kind) : paint.full}
          leafPath={blade(paint.kind, 0)}
          onSelectBud={onSelectBud}
        />
      )}

    </svg>
  );
}
