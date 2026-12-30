import { useMemo, useState } from 'react';
import {
  inferRecentEmotionalContext,
  matchWritingsForMoment,
  type EmotionGuideEntry,
  type RecentEntryLike,
  type Thought,
} from '@laifos/core';
import { getDemoRecentEntries } from './mocks/thoughts';
import { resolveMoment, searchThoughts } from './thoughtContent';

export type ThoughtsListFilter = 'all' | 'untilReady' | 'helpful';

export function useThoughtsListState({
  thoughts,
  recentEntries,
  catalog,
  demo,
}: {
  thoughts: readonly Thought[];
  catalog: readonly { id: string; label: string }[];
  recentEntries: readonly RecentEntryLike[];
  demo: boolean;
}) {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [listSort, setListSort] = useState<ThoughtsListFilter>('all');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerAiOpen, setPickerAiOpen] = useState(false);
  const [manualMoments, setManualMoments] = useState<EmotionGuideEntry[]>([]);
  const [manualQuery, setManualQuery] = useState('');
  const [excludedIds, setExcludedIds] = useState<string[]>([]);

  const applyMoment = (guides: EmotionGuideEntry[], queryText = '') => {
    setManualMoments(guides);
    setManualQuery(queryText);
    setExcludedIds([]);
  };

  const recentContext = useMemo(() => {
    const inferred = resolveMoment(recentEntries, catalog);
    if (inferred.source !== 'none' || !demo) return inferred;
    return inferRecentEmotionalContext(getDemoRecentEntries());
  }, [recentEntries, catalog, demo]);

  const untilReadyThoughts = useMemo(
    () => thoughts.filter((item) => !item.deletedAt && item.rereadMode === 'untilReady'),
    [thoughts],
  );

  const manual = Boolean(manualQuery.trim() || manualMoments.length);

  const matches = useMemo(() => {
    const input = manual
      ? {
          emotions: manualMoments.map((item) => item.label),
          queryText: manualQuery.trim() || undefined,
        }
      : {
          emotions: recentContext.emotions,
          triggers: recentContext.triggers,
          queryText: recentContext.queryText || undefined,
        };
    return matchWritingsForMoment({ ...input, limit: thoughts.length }, thoughts);
  }, [manual, manualMoments, manualQuery, recentContext, thoughts]);

  const recommended = matches.find((item) => !excludedIds.includes(item.thought.id)) ?? null;
  const hasNext = matches.some((item) => item !== recommended && !excludedIds.includes(item.thought.id));

  const hasHelpful = useMemo(
    () => thoughts.length > 1 && thoughts.some((item) => (item.helpfulCount ?? 0) > 0),
    [thoughts],
  );
  const hasUntilReady = untilReadyThoughts.length > 0;

  const activeFilter: ThoughtsListFilter =
    (listSort === 'untilReady' && !hasUntilReady) || (listSort === 'helpful' && !hasHelpful)
      ? 'all'
      : listSort;

  const filtered = useMemo(() => {
    const matched = searchThoughts(thoughts, query).filter((item) => {
      if (activeFilter === 'helpful') return (item.helpfulCount ?? 0) > 0;
      if (activeFilter === 'untilReady') return item.rereadMode === 'untilReady';
      return true;
    });
    return activeFilter === 'helpful'
      ? matched.slice().sort((a, b) => (b.helpfulCount ?? 0) - (a.helpfulCount ?? 0))
      : matched.sort((a, b) => Number(b.rereadMode === 'untilReady') - Number(a.rereadMode === 'untilReady'));
  }, [thoughts, activeFilter, query]);

  const contextLabel = manualQuery.trim()
    ? 'Para lo que estás viviendo ahora'
    : manualMoments.length > 0
      ? `Para cuando sientes ${manualMoments.map((m) => m.label.toLowerCase()).join(', ')}`
      : recentContext.label || 'Sugerido para este momento';

  return {
    query,
    setQuery,
    searchOpen,
    setSearchOpen,
    listSort: activeFilter,
    setListSort,
    pickerOpen,
    setPickerOpen,
    pickerAiOpen,
    setPickerAiOpen,
    manualMoments,
    applyMoment,
    manualQuery,
    excludedIds,
    setExcludedIds,
    recentContext,
    recommended,
    manual,
    hasNext,
    hasHelpful,
    hasUntilReady,
    filtered,
    contextLabel,
  };
}
