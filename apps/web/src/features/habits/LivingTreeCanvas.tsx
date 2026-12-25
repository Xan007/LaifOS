import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { timing } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { color, leaves } from './leaves';
import { LivingTreeCaption, LivingTreePlantingDock } from './LivingTreeDock';
import { LivingTreeSvg } from './LivingTreeSvg';
import {
  buildRootGeometry,
  buildTreeSkeleton,
  getAvailableBuds,
  getTreeStage,
  resolveLeafPlacements,
  type PlacedLeaf,
} from './treeGeometry';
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
  const [flexTrigger, setFlexTrigger] = useState<{ branchId: string; dir: 1 | -1; token: number } | null>(null);
  const trembleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onVis = () => setHidden(document.visibilityState === 'hidden');
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      if (trembleTimerRef.current !== null) window.clearTimeout(trembleTimerRef.current);
    };
  }, []);

  const skeleton = useMemo(() => buildTreeSkeleton(habit.id || 'default'), [habit.id]);
  const rawLeaves = useMemo(() => leaves(habit), [habit]);
  const foliage = useMemo(
    () => resolveLeafPlacements(rawLeaves, habit.leafSlots, skeleton),
    [rawLeaves, habit.leafSlots, skeleton],
  );
  const occupiedSlots = useMemo(() => new Set(foliage.map((f) => f.slot.id)), [foliage]);
  const availableBuds = useMemo(
    () => getAvailableBuds(occupiedSlots, 7, skeleton),
    [occupiedSlots, skeleton],
  );
  const stage = useMemo(() => getTreeStage(foliage.length), [foliage.length]);

  const roots = useMemo(() => (showRoots ? (habit.roots ?? []) : []), [showRoots, habit.roots]);
  const drawnRoots = useMemo(
    () => (showRoots ? buildRootGeometry(roots, habit.id || 'default') : []),
    [showRoots, roots, habit.id],
  );
  const hasRoots = showRoots && drawnRoots.length > 0;
  const negativeTotal = useMemo(
    () => Object.values(habit.log).reduce((sum, marks) => sum + marks.filter((m) => m === 'neg').length, 0),
    [habit.log],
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
    if (!plantingApi.flexBranchId) return;
    const branch = skeleton.branchMap.get(plantingApi.flexBranchId);
    setFlexTrigger({
      branchId: plantingApi.flexBranchId,
      dir: branch?.flexDir ?? 1,
      token: Date.now(),
    });
  }, [plantingApi.flexBranchId, skeleton.branchMap]);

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

  const handleLeafTap = (leaf: PlacedLeaf) => {
    setTrembleDate(leaf.date);
    setTooltipLeaf(leaf);
    triggerHaptic('selection');
    const branch = skeleton.branchMap.get(leaf.slot.branchId);
    setFlexTrigger({ branchId: leaf.slot.branchId, dir: branch?.flexDir ?? 1, token: Date.now() });
    if (trembleTimerRef.current !== null) window.clearTimeout(trembleTimerRef.current);
    trembleTimerRef.current = window.setTimeout(() => {
      setTrembleDate((prev) => (prev === leaf.date ? null : prev));
    }, 360);
    onSelectLeaf?.(leaf.date);
  };

  return (
    <figure className="tree-root relative" data-no-swipe="true" data-paused={hidden ? 'true' : 'false'}>
      <div className="relative mx-auto w-full">
        <LivingTreeSvg
          svgRef={plantingApi.svgRef}
          habit={habit}
          skeleton={skeleton}
          foliage={foliage}
          stage={stage}
          drawnRoots={drawnRoots}
          hasRoots={hasRoots}
          viewBox={viewBox}
          selectedDate={selectedDate}
          highlightDate={highlightDate}
          highlightDelay={highlightDelay}
          trembleDate={trembleDate}
          selectedRootId={selectedRootId}
          onSelectRoot={onSelectRoot}
          rootPulseKey={rootPulseKey}
          planting={plantingApi.planting}
          availableBuds={availableBuds}
          magnetBudId={plantingApi.magnetBudId}
          flying={plantingApi.flying}
          burst={plantingApi.burst}
          flexTrigger={flexTrigger}
          reduce={reduce}
          paused={hidden}
          onLeafTap={handleLeafTap}
          onSelectBud={plantingApi.plantAtBud}
        />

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
