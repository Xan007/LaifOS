import { useMemo, useState } from 'react';
import {
  inferRecentEmotionalContext,
  matchWritingsForMoment,
  type EmotionGuideEntry,
  type RecentEntryLike,
  type Thought,
} from '@laifos/core';
import { getDemoRecentEntries } from './mocks/thoughts';
import { searchThoughts } from './thoughtContent';

export function useThoughtsListState({
  thoughts,
  recentEntries,
  demo,
}: {
  thoughts: readonly Thought[];
  recentEntries: readonly RecentEntryLike[];
  demo: boolean;
}) {
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [listSort, setListSort] = useState<'all' | 'helpful'>('all');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerAiOpen, setPickerAiOpen] = useState(false);
  const [manualMoments, setManualMoments] = useState<EmotionGuideEntry[]>([]);
  const [manualQuery, setManualQuery] = useState('');
  const [excludedIds, setExcludedIds] = useState<string[]>([]);

  const recentContext = useMemo(() => {
    const inferred = inferRecentEmotionalContext(recentEntries);
    if (inferred.source !== 'none' || !demo) return inferred;
    return inferRecentEmotionalContext(getDemoRecentEntries());
  }, [recentEntries, demo]);

  const recommended = useMemo(() => {
    if (thoughts.length === 0) return null;
    const avgCoords = manualMoments.length > 0
      ? {
          valence: manualMoments.reduce((acc, g) => acc + g.coords.x, 0) / manualMoments.length,
          energy: manualMoments.reduce((acc, g) => acc + g.coords.y, 0) / manualMoments.length,
        }
      : undefined;
    const matchInput = manualMoments.length > 0
      ? { emotions: manualMoments.map((m) => m.label), coords: avgCoords, queryText: manualQuery || undefined, excludeIds: excludedIds, limit: 1 }
      : { emotions: recentContext.emotions, triggers: recentContext.triggers, excludeIds: excludedIds, limit: 1 };
    const next = matchWritingsForMoment(matchInput, thoughts)[0];
    if (next) return next;
    return matchWritingsForMoment({ ...matchInput, excludeIds: [] }, thoughts)[0] ?? null;
  }, [thoughts, manualMoments, manualQuery, recentContext, excludedIds]);

  const hasHelpful = useMemo(
    () => thoughts.length > 1 && thoughts.some((item) => (item.helpfulCount ?? 0) > 0),
    [thoughts],
  );
  const filtered = useMemo(() => {
    const matched = searchThoughts(thoughts, query).filter(
      (item) => listSort !== 'helpful' || (item.helpfulCount ?? 0) > 0,
    );
    return listSort === 'helpful'
      ? matched.slice().sort((a, b) => (b.helpfulCount ?? 0) - (a.helpfulCount ?? 0))
      : matched;
  }, [thoughts, listSort, query]);

  const contextLabel = manualMoments.length > 0
    ? `Para cuando sientes ${manualMoments.map((m) => m.label.toLowerCase()).join(', ')}`
    : recentContext.label || 'Un escrito tuyo para tener a mano';

  return {
    query, setQuery,
    searchOpen, setSearchOpen,
    listSort, setListSort,
    pickerOpen, setPickerOpen,
    pickerAiOpen, setPickerAiOpen,
    manualMoments, setManualMoments,
    manualQuery, setManualQuery,
    excludedIds, setExcludedIds,
    recentContext, recommended, hasHelpful, filtered, contextLabel,
  };
}
