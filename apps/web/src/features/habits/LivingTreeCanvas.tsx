import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { timing } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { buildRootGeometry } from './canopyGeometry';
import { color, leaves } from './leaves';
import { LivingTreeBranch } from './LivingTreeBranch';
import { LivingTreeCaption, LivingTreePlantingDock } from './LivingTreeDock';
import {
  TreeAtmosphere,
  TreeBlossoms,
  TreeParticleBurst,
  TreePlantingOverlay,
  TreeRootsLayer,
} from './LivingTreeEffects';
import {
  getAvailableBuds,
  getTreeStage,
  resolveLeafPlacements,
  TREE_BRANCHES,
  type PlacedLeaf,
  type TreeBranch,
} from './tree-geometry';
import { useLeafPlanting } from './useLeafPlanting';
import type { Habit } from './types';
import './living-tree.css';

export interface LivingTreeCanvasProps {
  habit: Habit;
  selectedDate?: string;
  onSelectLeaf?: (date: string) => void;
  onRemoveLeaf?: (date: string) => void;
  selectedRootId?: string;
  onSelectRoot?: (id: string) => void;
  showRoots?: boolean;
  highlightDate?: string;
  highlightDelay?: number;
  showCaption?: boolean;
  rootPulseKey?: number;
  plantingRequest?: { date: string; kind: 'full' | 'minimal'; token: number } | null;
  onPlantCommit?: (date: string, kind: 'full' | 'minimal', slotId: string) => void;
  onPlantCancel?: () => void;
}

export function LivingTreeCanvas({
  habit,
  selectedDate,
  onSelectLeaf,
  onRemoveLeaf,
  selectedRootId,
  onSelectRoot,
  showRoots = true,
  highlightDate,
  highlightDelay = 0,
  showCaption = true,
  rootPulseKey,
  plantingRequest,
  onPlantCommit,
  onPlantCancel,
}: LivingTreeCanvasProps) {
  const reduce = Boolean(useReducedMotion());
  const [hidden, setHidden] = useState(
    () => typeof document !== 'undefined' && document.visibilityState === 'hidden',
  );
  const [trembleDate, setTrembleDate] = useState<string | null>(null);
  const [tooltipLeaf, setTooltipLeaf] = useState<PlacedLeaf | null>(null);

  useEffect(() => {
    const onVis = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const rawLeaves = useMemo(() => leaves(habit), [habit]);
  const foliage = useMemo(
    () => resolveLeafPlacements(rawLeaves, habit.leafSlots),
    [rawLeaves, habit.leafSlots],
  );
  const occupiedSlots = useMemo(() => new Set(foliage.map((f) => f.slot.id)), [foliage]);
  const availableBuds = useMemo(() => getAvailableBuds(occupiedSlots, 7), [occupiedSlots]);
  const stage = useMemo(() => getTreeStage(foliage.length), [foliage.length]);

  const roots = useMemo(() => (showRoots ? (habit.roots ?? []) : []), [showRoots, habit.roots]);
  const drawnRoots = useMemo(
    () => (showRoots ? buildRootGeometry(roots) : []),
    [showRoots, roots],
  );
  const hasRoots = showRoots && drawnRoots.length > 0;
  const negativeTotal = Object.values(habit.log).reduce(
    (sum, marks) => sum + marks.filter((m) => m === 'neg').length,
    0,
  );

  const plantingApi = useLeafPlanting({
    availableBuds,
    reducedMotion: reduce,
    leafColor: (kind) => color(habit, kind),
    onCommitPlant: (date, kind, slotId) => {
      onPlantCommit?.(date, kind, slotId);
    },
  });

  useEffect(() => {
    if (!plantingRequest) return;
    plantingApi.startPlanting(plantingRequest.date, plantingRequest.kind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plantingRequest?.token]);

  useEffect(() => {
    if (!tooltipLeaf) return;
    const id = window.setTimeout(() => setTooltipLeaf(null), 2800);
    return () => window.clearTimeout(id);
  }, [tooltipLeaf]);

  const viewBox = hasRoots ? '0 -12 360 344' : '0 -12 360 266';
  const vbHeight = hasRoots ? 344 : 266;
  const fullCount = foliage.filter((l) => l.type === 'full').length;
  const minimalCount = foliage.filter((l) => l.type === 'minimal').length;
  const fullColor = color(habit, 'full');
  const minimalColor = color(habit, 'minimal');
  const backBark = 'color-mix(in oklab, var(--ink) 34%, oklch(46% .06 58))';
  const frontBark = 'color-mix(in oklab, var(--ink) 52%, oklch(58% .085 60))';

  const handleLeafTap = (leaf: PlacedLeaf) => {
    setTrembleDate(leaf.date);
    setTooltipLeaf(leaf);
    triggerHaptic('selection');
    window.setTimeout(() => setTrembleDate((prev) => (prev === leaf.date ? null : prev)), 360);
    onSelectLeaf?.(leaf.date);
  };

  const renderBranch = (branch: TreeBranch) => (
    <LivingTreeBranch
      key={branch.id}
      branch={branch}
      habit={habit}
      bark={branch.layer === 'back' ? backBark : frontBark}
      leaves={foliage.filter((f) => f.slot.branchId === branch.id)}
      isFlexing={plantingApi.flexBranchId === branch.id}
      selectedDate={selectedDate}
      highlightDate={highlightDate}
      highlightDelay={highlightDelay}
      trembleDate={trembleDate}
      reduce={reduce}
      onLeafTap={handleLeafTap}
    />
  );

  return (
    <figure className="tree-root relative" data-no-swipe="true" data-paused={hidden ? 'true' : 'false'}>
      <div className="relative mx-auto w-full">
        <svg
          ref={plantingApi.svgRef}
          viewBox={viewBox}
          style={plantingApi.planting ? { touchAction: 'none' } : undefined}
          className={`mx-auto w-full select-none ${hasRoots ? 'h-64 sm:h-76' : 'h-56 sm:h-68'}`}
          role="img"
          aria-label={`Árbol con ${foliage.length} ${foliage.length === 1 ? 'hoja' : 'hojas'} y ${roots.length} ${roots.length === 1 ? 'raíz' : 'raíces'}`}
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

          {TREE_BRANCHES.filter((b) => b.layer === 'back').map(renderBranch)}

          <g aria-hidden="true">
            <path
              d="M148 244 Q173 240 172 214 C172 184 164 166 175 130 Q185 106 174 72 Q191 102 182 138 C175 168 189 190 186 214 Q184 239 212 244 Q180 240 148 244"
              fill={frontBark}
            />
            <path
              d="M174 236 C176 208 172 176 177 138"
              fill="none"
              stroke="var(--bg-canvas)"
              strokeWidth={1.6}
              strokeLinecap="round"
              opacity={0.18}
            />
          </g>

          {TREE_BRANCHES.filter((b) => b.layer === 'front').map(renderBranch)}

          <path
            d="M64 245 Q162 238 296 245 M114 249 Q182 245 246 249"
            stroke="var(--ink-faint)"
            opacity={0.46}
            fill="none"
            strokeLinecap="round"
          />

          <TreeBlossoms totalLeaves={foliage.length} blossomColor={minimalColor} reduce={reduce} />

          {(plantingApi.planting || plantingApi.flying) && (
            <TreePlantingOverlay
              availableBuds={plantingApi.planting ? availableBuds : []}
              magnetBudId={plantingApi.magnetBudId}
              budColor={plantingApi.planting ? color(habit, plantingApi.planting.kind) : fullColor}
              flying={plantingApi.flying}
              flyingColor={plantingApi.flying ? color(habit, plantingApi.flying.kind) : fullColor}
              onSelectBud={plantingApi.plantAtBud}
            />
          )}

          {plantingApi.burst && <TreeParticleBurst burst={plantingApi.burst} />}
        </svg>

        <AnimatePresence>
          {tooltipLeaf && !plantingApi.planting && (
            <motion.div
              key={tooltipLeaf.date}
              role="status"
              initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, transition: timing.leave }}
              transition={timing.quick}
              style={{
                left: `${Math.min(82, Math.max(18, (tooltipLeaf.slot.x / 360) * 100))}%`,
                top: `${Math.max(6, ((tooltipLeaf.slot.y + 12) / vbHeight) * 100 - 14)}%`,
                transformOrigin: '50% 100%',
              }}
              className="absolute z-20 flex -translate-x-1/2 items-center gap-2 whitespace-nowrap rounded-full border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-1 text-[11px] font-medium text-[var(--ink)]"
            >
              <span>
                {tooltipLeaf.type === 'full' ? 'Hoja completa' : 'Hoja mínima'} —{' '}
                {new Date(tooltipLeaf.date).toLocaleDateString('es', { day: 'numeric', month: 'short' })}
              </span>
              {onRemoveLeaf && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveLeaf(tooltipLeaf.date);
                    setTooltipLeaf(null);
                  }}
                  className="cursor-pointer rounded-full px-1.5 py-0.5 text-[11px] font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                >
                  Quitar
                </button>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <LivingTreePlantingDock
        plantingApi={plantingApi}
        leafColor={plantingApi.planting ? color(habit, plantingApi.planting.kind) : fullColor}
        reduce={reduce}
        onCancel={onPlantCancel}
      />

      {showCaption && (
        <LivingTreeCaption
          fullCount={fullCount}
          minimalCount={minimalCount}
          fullColor={fullColor}
          minimalColor={minimalColor}
          showRoots={showRoots}
          rootsCount={roots.length}
          showNegatives={habit.kind !== 'positive'}
          negativeTotal={negativeTotal}
        />
      )}
    </figure>
  );
}
