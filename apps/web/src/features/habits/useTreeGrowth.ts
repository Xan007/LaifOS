import { MAX_VISIBLE_CANOPY_LEAVES } from '@laifos/core';
import { useMemo } from 'react';
import { civil } from '../schedule/calendar';
import { speciesFor } from './species';
import { activeCanopyLeaves, growthFor, lastCompletedDate, leaves, treeVitality } from './leaves';
import { buildTreeSkeleton, getTreeStage, resolveLeafPlacements } from './treeGeometry';
import type { Habit } from './types';

export function useTreeGrowth(habit: Habit, burningLeafDate?: string | null) {
  const growth = useMemo(() => growthFor(habit), [habit]);
  const vitality = useMemo(() => treeVitality(habit), [habit]);
  const kind = speciesFor(habit);
  const rooted = Boolean(habit.roots?.length);
  const generations = habit.generations ?? [];
  // Structural stage and branch skeleton use structuralTotal so burning 1 leaf never downgrades the tree.
  const stage = useMemo(() => getTreeStage(growth.structuralTotal, growth.full), [growth]);
  const skeletonSeed = growth.generationNumber === 1 ? habit.id : `${habit.id}-g${growth.generationNumber}`;
  const skeleton = useMemo(
    () => buildTreeSkeleton(skeletonSeed, growth.structuralTotal, rooted, kind),
    [skeletonSeed, growth.structuralTotal, rooted, kind],
  );
  const allHistoricalCount = useMemo(() => leaves(habit).length, [habit]);
  const activeLeaves = useMemo(
    () => activeCanopyLeaves(habit, burningLeafDate),
    [habit, burningLeafDate],
  );
  const sownToday = useMemo(() => {
    const cutoff = lastCompletedDate(habit);
    return Boolean(cutoff && cutoff >= civil());
  }, [habit]);

  const foliage = useMemo(() => {
    // Keep the mature canopy readable by showing the most recent window of leaves without overcrowding.
    const offset = Math.max(0, activeLeaves.length - MAX_VISIBLE_CANOPY_LEAVES);
    const visible = offset > 0 ? activeLeaves.slice(offset) : activeLeaves;
    const placed = resolveLeafPlacements(visible, habit.leafSlots, skeleton);
    const fruitMap = new Map<number, number>();
    if (growth.fruitCount > 0 && placed.length > 0) {
      for (let i = 0; i < growth.fruitCount; i += 1) {
        const idx = Math.min(placed.length - 1, Math.floor(((i + 0.5) * placed.length) / growth.fruitCount));
        if (!fruitMap.has(idx)) fruitMap.set(idx, i);
      }
    }
    return placed.map((leaf, i) => {
      const fruitIndex = fruitMap.get(i);
      return {
        ...leaf,
        ordinal: offset + i + 1,
        latest: i === placed.length - 1,
        matured: growth.matureDates.has(leaf.date),
        fruit: fruitIndex !== undefined,
        fruitIndex,
      };
    });
  }, [activeLeaves, growth, habit.leafSlots, skeleton]);

  return {
    skeleton,
    stage,
    foliage,
    growth,
    vitality,
    generations,
    activeLeafCount: growth.total,
    structuralLeafCount: growth.structuralTotal,
    totalHistoricalLeaves: allHistoricalCount,
    sownToday,
  };
}
