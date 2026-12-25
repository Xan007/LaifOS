import { useMemo, type RefObject } from 'react';
import { color } from './leaves';
import { ArticulatedBranch } from './LivingTreeBranchNode';
import {
  TreeAtmosphere,
  TreeParticleBurst,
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
import type { FlyingLeafState, PlantingBurst } from './useLeafPlanting';
import type { Habit } from './types';

export interface LivingTreeSvgProps {
  svgRef: RefObject<SVGSVGElement | null>;
  habit: Habit;
  skeleton: TreeSkeleton;
  foliage: readonly PlacedLeaf[];
  stage: TreeStageInfo;
  drawnRoots: readonly DrawnRoot[];
  hasRoots: boolean;
  viewBox: string;
  selectedDate?: string;
  highlightDate?: string;
  highlightDelay: number;
  trembleDate: string | null;
  selectedRootId?: string;
  onSelectRoot?: (id: string) => void;
  rootPulseKey?: number;
  planting: { date: string; kind: 'full' | 'minimal' } | null;
  availableBuds: readonly TreeSlot[];
  magnetBudId: string | null;
  flying: FlyingLeafState | null;
  burst: PlantingBurst | null;
  flexTrigger: { branchId: string; dir: 1 | -1; token: number } | null;
  reduce: boolean;
  paused: boolean;
  onLeafTap: (leaf: PlacedLeaf) => void;
  onSelectBud: (slot: TreeSlot) => void;
}

export function LivingTreeSvg(props: LivingTreeSvgProps) {
  const {
    svgRef,
    habit,
    skeleton,
    foliage,
    stage,
    drawnRoots,
    hasRoots,
    viewBox,
    selectedDate,
    highlightDate,
    highlightDelay,
    trembleDate,
    selectedRootId,
    onSelectRoot,
    rootPulseKey,
    planting,
    availableBuds,
    magnetBudId,
    flying,
    burst,
    flexTrigger,
    reduce,
    paused,
    onLeafTap,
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
    for (const b of skeleton.blossoms) {
      if (foliage.length < b.threshold) continue;
      const list = map.get(b.branchId) ?? [];
      list.push(b);
      map.set(b.branchId, list);
    }
    return map;
  }, [foliage.length, skeleton.blossoms]);

  const fullColor = color(habit, 'full');
  const minimalColor = color(habit, 'minimal');
  const backBark = 'color-mix(in oklab, var(--ink) 43%, oklch(49% .065 58))';
  const frontBark = 'color-mix(in oklab, var(--ink) 54%, oklch(58% .085 60))';
  const backLimbs = skeleton.trunk.children.filter((b) => b.layer === 'back');
  const frontLimbs = skeleton.trunk.children.filter((b) => b.layer === 'front');

  return (
    <svg
      ref={svgRef}
      viewBox={viewBox}
      style={{ touchAction: planting ? 'none' : 'pan-y' }}
      {...svgPointerHandlers}
      className={`mx-auto w-full select-none ${hasRoots ? 'h-64 sm:h-76' : 'h-56 sm:h-68'}`}
      role="img"
      aria-label={`Árbol con ${foliage.length} ${foliage.length === 1 ? 'hoja' : 'hojas'} y ${drawnRoots.length} ${drawnRoots.length === 1 ? 'raíz' : 'raíces'}`}
    >
      <TreeAtmosphere stage={stage} haloColor={fullColor} reduce={reduce} />

      {hasRoots && (
        <TreeRootsLayer
          drawnRoots={drawnRoots}
          selectedRootId={selectedRootId}
          onSelectRoot={onSelectRoot}
          workingColor={fullColor}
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
          {backLimbs.map((limb) => (
            <ArticulatedBranch
              key={limb.id}
              node={limb}
              habit={habit}
              bark={backBark}
              leavesByBranch={leavesByBranch}
              blossomsByBranch={blossomsByBranch}
              blossomColor={minimalColor}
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

          <g aria-hidden="true">
            <path d={skeleton.trunk.path} fill={frontBark} />
            <path
              d={skeleton.trunk.highlightPath}
              fill="none"
              stroke="var(--bg-canvas)"
              strokeWidth={1.6}
              strokeLinecap="round"
              opacity={0.18}
            />
          </g>

          {frontLimbs.map((limb) => (
            <ArticulatedBranch
              key={limb.id}
              node={limb}
              habit={habit}
              bark={frontBark}
              leavesByBranch={leavesByBranch}
              blossomsByBranch={blossomsByBranch}
              blossomColor={minimalColor}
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
        </g>
      </g>

      <path
        d="M64 246 Q180 239 296 246 M114 250 Q180 245 246 250"
        stroke="var(--ink-faint)"
        opacity={0.44}
        fill="none"
        strokeLinecap="round"
        aria-hidden="true"
      />

      {(planting || flying) && (
        <TreePlantingOverlay
          availableBuds={planting ? availableBuds : []}
          magnetBudId={magnetBudId}
          budColor={planting ? color(habit, planting.kind) : fullColor}
          flying={flying}
          flyingColor={flying ? color(habit, flying.kind) : fullColor}
          onSelectBud={onSelectBud}
        />
      )}

      {burst && <TreeParticleBurst burst={burst} />}
    </svg>
  );
}
