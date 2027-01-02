import { useId, useMemo, useRef } from 'react';
import { describeTrainingLinkEs, type WorkoutTemplate } from '@laifos/core';
import { Dumbbell } from 'lucide-react';
import { useReducedMotion } from 'motion/react';
import { Blossom, Fruit } from './Botany';
import { GroveBackdrop } from './GroveBackdrop';
import { LivingSoil } from './LivingSoil';
import { TreeRootsLayer } from './LivingTreeEffects';
import { Crown } from './Crown';
import { BotanicalArt, Bud, LeafArt } from './BotanicalArt';
import { generationOrderLabel, weeklyQuotaFor } from './leaves';
import { useTreePaint } from './TreeFinish';
import { buildRootGeometry, type PlacedLeaf, type TreeBranchNode } from './treeGeometry';
import { useTreeGrowth } from './useTreeGrowth';
import { useTreePointerPhysics } from './useTreePointerPhysics';
import type { Habit } from './types';

const scales = { sprout: 0.92, sapling: 0.94, young: 0.96, lush: 0.98, mature: 1 };

export function GardenTree({
  habit,
  paused,
  preview = false,
  trainingTemplates = [],
}: {
  habit: Habit;
  paused: boolean;
  preview?: boolean;
  trainingTemplates?: readonly WorkoutTemplate[];
}) {
  const { stage, skeleton, foliage, vitality, growth, generations, activeLeafCount } = useTreeGrowth(habit);
  const quota = useMemo(() => weeklyQuotaFor(habit), [habit]);
  const linkedLabel = describeTrainingLinkEs(habit.linkedTraining, trainingTemplates);
  const svgRef = useRef<SVGSVGElement>(null);
  const reduce = Boolean(useReducedMotion());
  const gradId = `garden-aura-${useId().replace(/:/g, '')}`;
  const { registerLeaf, registerBranch, svgPointerHandlers } = useTreePointerPhysics({
    svgRef,
    skeleton,
    foliage,
    flexTrigger: null,
    reduce,
    paused,
    disabled: false,
  });
  const paint = useTreePaint(habit, vitality.state, activeLeafCount);
  const scale = scales[stage.id];
  const flowers =
    vitality.state === 'dormant' ? [] : skeleton.blossoms.slice(0, stage.blossomCount);
  const byBranch = new Map<string, PlacedLeaf[]>();
  for (const leaf of foliage.slice(-80)) {
    const id = leaf.slot.branchId;
    const list = byBranch.get(id) ?? [];
    list.push(leaf);
    byBranch.set(id, list);
  }
  const leafScale =
    vitality.state === 'vibrant' ? 1.12 : vitality.state === 'autumn' ? 1.08 : 0.9;
  const auraOpacity =
    vitality.state === 'vibrant'
      ? 'var(--tree-aura-op, 0.15)'
      : vitality.state === 'autumn'
        ? 'calc(var(--tree-aura-op, 0.15) * 0.45)'
        : '0';

  function branch(node: TreeBranchNode) {
    const branchLeaves = byBranch.get(node.id) ?? [];
    return (
      <g key={node.id} data-branch-id={node.id} ref={(el) => registerBranch(node.id, el)}>
        <g
          className="tree-sway"
          style={{
            transformOrigin: node.pivotX + 'px ' + node.pivotY + 'px',
            animationDelay: -(node.tipX % 8) + 's',
            ['--sway-deg' as string]: node.swayDeg + 'deg',
          }}
        >
          {!node.depth && !paint.sprout && <Crown skeleton={skeleton} count={activeLeafCount} paint={paint} />}
          <path d={node.path} fill={paint.limb} className="tree-bark" opacity={vitality.state === 'dormant' ? 0.82 : 1} />
          {!node.depth && (
            <path
              d={node.highlightPath}
              stroke="oklch(81% .1 70)"
              strokeWidth="1.6"
              fill="none"
              opacity=".32"
              strokeLinecap="round"
            />
          )}
          {node.children.map(branch)}
          {!node.depth && paint.sprout && <Bud paint={paint} trunk={node} />}
          {branchLeaves.map((leaf) => (
            <g key={leaf.date} ref={(el) => registerLeaf(leaf.date, el)}>
              <path d={leaf.stem} stroke={paint.wood} opacity={paint.sprout ? 1 : 0.55} strokeWidth={paint.sprout ? 1.1 : 0.62} fill="none" />
              <g transform={leaf.transform}>
                <g transform={`scale(${leafScale})`}>
                  <LeafArt paint={paint} leaf={leaf} />
                </g>
              </g>
            </g>
          ))}
          {branchLeaves
            .filter((leaf) => leaf.fruit && paint.vitality !== 'dormant')
            .map((leaf) => (
              <Fruit
                key={`fruit-${leaf.date}`}
                x={leaf.slot.anchorX}
                y={leaf.slot.anchorY}
                color={paint.fruit}
                bark={paint.bark}
              />
            ))}
          {flowers
            .filter((f) => f.branchId === node.id)
            .map((f) => (
              <Blossom key={f.id} x={f.x} y={f.y} color={paint.blossom} />
            ))}
        </g>
      </g>
    );
  }

  if (preview) {
    const bounds = paint.sprout ? '95 75 170 170' : '40 -22 280 280';
    return (
      <svg aria-hidden="true" viewBox={bounds} data-paused="true" className="tree-root pointer-events-none size-14 shrink-0">
        <BotanicalArt paint={paint} trunk={skeleton.trunk} />
        {branch(skeleton.trunk)}
      </svg>
    );
  }

  const width = 360 / scale;
  const quotaLine = quota.isWeekPaused
    ? 'Semana en pausa'
    : quota.target !== null
      ? quota.met
        ? `Meta semanal lista (${quota.completed} de ${quota.target})`
        : `${quota.completed} de ${quota.target} esta semana`
      : null;

  return (
    <div className="flex w-full flex-col" data-vitality={vitality.state} data-paused={paused}>
      <svg
        ref={svgRef}
        {...svgPointerHandlers}
        aria-hidden="true"
        className="mx-auto block w-full max-w-[min(30rem,48svh)]"
        viewBox={`${180 - width / 2} ${245 - 260 / scale} ${width} ${340 / scale}`}
      >
        {vitality.state !== 'dormant' && (
          <>
            <defs>
              <radialGradient id={gradId} cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={paint.auraColor} stopOpacity="1" />
                <stop offset="58%" stopColor={paint.auraColor} stopOpacity="0.28" />
                <stop offset="100%" stopColor={paint.auraColor} stopOpacity="0" />
              </radialGradient>
            </defs>
            <circle
              cx="180"
              cy="138"
              r={Math.round(stage.haloRadius * 0.92)}
              fill={`url(#${gradId})`}
              className="tree-aura"
              style={{ opacity: auraOpacity }}
            />
          </>
        )}
        <GroveBackdrop generations={generations} vitality={vitality.state} reduce={reduce} />
        <BotanicalArt paint={paint} trunk={skeleton.trunk} />
        <TreeRootsLayer sprout={paint.sprout} drawnRoots={buildRootGeometry(habit.roots ?? [], habit.id)} workingColor={paint.full} reduce={reduce} />
        {branch(skeleton.trunk)}
        <LivingSoil level={growth.soilLevel} seed={habit.id || 'default'} paint={paint} />
      </svg>
      <p className="mt-1 text-center text-xs text-[var(--ink-soft)]">
        {generations.length > 0 && `${generationOrderLabel(growth.generationNumber)}, `}
        {stage.label}
        {activeLeafCount > 0 && `, ${activeLeafCount} ${activeLeafCount === 1 ? 'hoja' : 'hojas'}`}
      </p>
      {(quotaLine || linkedLabel) && (
        <div className="mt-1 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[11px]">
          {quotaLine && (
            <span className={quota.atRisk ? 'font-medium text-[oklch(0.64_0.13_68)]' : 'text-[var(--ink-soft)]'}>
              {quotaLine}
            </span>
          )}
          {linkedLabel && (
            <span className="inline-flex items-center gap-1 text-[var(--ink-faint)]">
              <Dumbbell size={11} aria-hidden="true" />
              <span>Entreno</span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}
