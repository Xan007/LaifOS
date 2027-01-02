import { useTreeGrowth } from './useTreeGrowth';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { timing } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';
import { blade, speciesFor } from './species';
import { color } from './leaves';
import { LivingTreeCaptionBar } from './LivingTreeCaptionBar';
import { LivingTreePlantingDock } from './LivingTreeDock';
import { LivingTreeSvg } from './LivingTreeSvg';
import { buildRootGeometry, getAvailableBuds, type PlacedLeaf } from './treeGeometry';
import { useLeafPlanting } from './useLeafPlanting';
import type { Habit } from './types';
import './living-tree.css';

export interface LivingTreeCanvasProps {
  habit: Habit;
  selectedDate?: string;
  burningLeafDate?: string | null;
  onSelectLeaf?: (date: string, anchor: Element) => void;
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
  onRequestRebirth?: () => void;
}

const STAGE_ORDER = ['sprout', 'sapling', 'young', 'lush', 'mature'] as const;

export function LivingTreeCanvas({
  habit,
  selectedDate,
  burningLeafDate,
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
  onRequestRebirth,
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

  const { skeleton, stage, foliage, growth, vitality, generations, activeLeafCount } = useTreeGrowth(
    habit,
    burningLeafDate,
  );
  const [inspectedFruit, setInspectedFruit] = useState<number | null>(null);
  const [growthPulseKey, setGrowthPulseKey] = useState(0);
  const prevRef = useRef({ id: habit.id, stage: stage.id, vitality: vitality.state });

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = { id: habit.id, stage: stage.id, vitality: vitality.state };
    if (prev.id !== habit.id) return;
    const leveledUp = STAGE_ORDER.indexOf(stage.id) > STAGE_ORDER.indexOf(prev.stage);
    const revived = prev.vitality !== 'vibrant' && vitality.state === 'vibrant';
    if (leveledUp || revived) {
      setGrowthPulseKey((n) => n + 1);
      setFlexTrigger({ branchId: skeleton.trunk.id, dir: 1, token: Date.now() });
    }
  }, [habit.id, stage.id, vitality.state, skeleton.trunk.id]);

  const occupiedSlots = useMemo(() => new Set(foliage.map((f) => f.slot.id)), [foliage]);
  const availableBuds = useMemo(() => getAvailableBuds(occupiedSlots, 7, skeleton), [occupiedSlots, skeleton]);
  const roots = useMemo(() => (showRoots ? (habit.roots ?? []) : []), [showRoots, habit.roots]);
  const drawnRoots = useMemo(
    () => (showRoots ? buildRootGeometry(roots, habit.id || 'default') : []),
    [showRoots, roots, habit.id],
  );
  const hasRoots = showRoots && drawnRoots.length > 0;

  const [inspected, inspect] = useState<string>();
  const [unfolding, unfold] = useState<string>();
  useEffect(() => {
    if (!unfolding) return;
    const timer = window.setTimeout(() => unfold(undefined), 1200);
    return () => window.clearTimeout(timer);
  }, [unfolding]);

  const plantingApi = useLeafPlanting({
    availableBuds,
    reducedMotion: reduce,
    onCommitPlant: (date, kind, slotId) => {
      unfold(date);
      onPlantCommit?.(date, kind, slotId);
    },
  });

  useEffect(() => {
    if (!plantingApi.flexBranchId) return;
    const branch = skeleton.branchMap.get(plantingApi.flexBranchId);
    setFlexTrigger({ branchId: plantingApi.flexBranchId, dir: branch?.flexDir ?? 1, token: Date.now() });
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
  const kind = speciesFor(habit);
  const leafPath = blade(kind, 0);
  const fullColor = color(habit, 'full');

  const handleLeafTap = (leaf: PlacedLeaf, anchor: Element) => {
    setTrembleDate(leaf.date);
    if (!onSelectLeaf) setTooltipLeaf(leaf);
    triggerHaptic('selection');
    const branch = skeleton.branchMap.get(leaf.slot.branchId);
    setFlexTrigger({ branchId: leaf.slot.branchId, dir: branch?.flexDir ?? 1, token: Date.now() });
    if (trembleTimerRef.current !== null) window.clearTimeout(trembleTimerRef.current);
    trembleTimerRef.current = window.setTimeout(() => {
      setTrembleDate((prev) => (prev === leaf.date ? null : prev));
    }, 360);
    onSelectLeaf?.(leaf.date, anchor);
  };

  const previewDate = inspected ?? unfolding ?? selectedDate;
  const preview = previewDate && foliage.find((leaf) => leaf.date === previewDate);
  const inspectTarget = (target: EventTarget | null) => {
    const item = target instanceof Element ? target.closest('[data-leaf-date]') : null;
    inspect(item?.getAttribute('data-leaf-date') ?? undefined);
  };

  return (
    <figure
      className="tree-root relative"
      data-no-swipe="true"
      data-paused={hidden ? 'true' : 'false'}
      data-vitality={vitality.state}
    >
      <div
        className="relative mx-auto w-full"
        onPointerOver={(event) => { if (event.pointerType === 'mouse') inspectTarget(event.target); }}
        onPointerLeave={() => inspect(undefined)}
        onFocus={(event) => inspectTarget(event.target)}
        onBlur={() => inspect(undefined)}
      >
        <LivingTreeSvg
          svgRef={plantingApi.svgRef} habit={habit} skeleton={skeleton} foliage={foliage}
          activeLeafCount={activeLeafCount} generations={generations} generationNumber={growth.generationNumber}
          soilLevel={growth.soilLevel} stage={stage} vitality={vitality.state}
          drawnRoots={drawnRoots} hasRoots={hasRoots} viewBox={viewBox}
          selectedDate={selectedDate} highlightDate={highlightDate ?? unfolding}
          highlightDelay={unfolding ? 0.24 : highlightDelay} trembleDate={trembleDate}
          burningLeafDate={burningLeafDate} selectedRootId={selectedRootId} onSelectRoot={onSelectRoot}
          rootPulseKey={rootPulseKey} growthPulseKey={growthPulseKey}
          planting={plantingApi.planting} availableBuds={availableBuds}
          magnetBudId={plantingApi.magnetBudId} flying={plantingApi.flying} flexTrigger={flexTrigger}
          reduce={reduce} paused={hidden} onLeafTap={handleLeafTap}
          onFruitInspect={setInspectedFruit} onSelectBud={plantingApi.plantAtBud}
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
                {tooltipLeaf.type === 'full' ? 'Hoja completa' : 'Hoja mínima'}{' '}
                {new Date(tooltipLeaf.date).toLocaleDateString('es', { day: 'numeric', month: 'short' })}
              </span>
              {onRemoveLeaf && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onRemoveLeaf(tooltipLeaf.date); setTooltipLeaf(null); }}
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
        leafPath={leafPath}
        reduce={reduce}
        onCancel={onPlantCancel}
      />

      {showCaption && (
        <LivingTreeCaptionBar
          stage={stage}
          activeLeafCount={activeLeafCount}
          generationNumber={growth.generationNumber}
          hasGenerations={generations.length > 0}
          vitality={vitality}
          preview={preview || undefined}
          previewNote={preview ? habit.leafNotes?.[preview.date] : undefined}
          inspectedFruit={inspectedFruit}
          canRebirth={growth.canRebirth}
          plantingActive={Boolean(plantingApi.planting)}
          reduce={reduce}
          onRequestRebirth={onRequestRebirth}
        />
      )}
    </figure>
  );
}
