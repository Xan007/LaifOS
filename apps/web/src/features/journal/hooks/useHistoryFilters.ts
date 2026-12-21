import { useMemo, useState } from 'react';
import {
  type JournalEmotion,
  type JournalEntry,
  type JournalTemplate,
  semanticSearchEntries,
  stripHtml,
} from '../journal';
import { newestFirst } from '../journalOrder';
import type { SearchMode } from '../types';

export function useHistoryFilters(
  entries: JournalEntry[],
  emotions: JournalEmotion[],
  templates: JournalTemplate[],
) {
  const [searchMode, setSearchMode] = useState<SearchMode>('text');
  const [query, setQuery] = useState('');
  const [selectedEmotion, setSelectedEmotion] = useState<string | null>(null);
  const [selectedTemplate, setSelectedTemplate] = useState<string>('all');
  const [onlyReread, setOnlyReread] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);

  const emotionById = useMemo(() => new Map(emotions.map((e) => [e.id, e])), [emotions]);

  const filterTemplates = useMemo(() => {
    const core = templates.filter((t) => ['diario', 'ansiedad', 'libre', 'reflexion'].includes(t.id));
    const custom = templates.filter((t) => !t.builtin);
    return [...core, ...custom];
  }, [templates]);

  const filteredResults = useMemo(() => {
    const q = query.trim().toLowerCase();

    const base =
      searchMode === 'semantic'
        ? semanticSearchEntries(entries, emotions, query)
        : entries
            .filter((entry) => {
              if (!q) return true;
              const plain = `${entry.title} ${stripHtml(entry.contentHtml)}`.toLowerCase();
              const emotionMatch = entry.emotions.some((id) =>
                (emotionById.get(id)?.label ?? '').toLowerCase().includes(q),
              );
              return plain.includes(q) || emotionMatch;
            })
            .map((entry) => ({ entry, reason: '' }));

    return base.filter(({ entry }) => {
      if (selectedEmotion && !entry.emotions.includes(selectedEmotion)) {
        return false;
      }
      if (selectedTemplate !== 'all' && entry.templateId !== selectedTemplate) {
        return false;
      }
      if (onlyReread && !entry.forReread) return false;
      return true;
    }).sort((a, b) => newestFirst(a.entry, b.entry));
  }, [entries, emotions, emotionById, query, searchMode, selectedEmotion, selectedTemplate, onlyReread]);

  const activeFilterCount =
    (selectedEmotion ? 1 : 0) + (selectedTemplate !== 'all' ? 1 : 0) + (onlyReread ? 1 : 0);

  const clearFilters = () => {
    setSelectedEmotion(null);
    setSelectedTemplate('all');
    setOnlyReread(false);
  };

  return {
    searchMode,
    setSearchMode,
    query,
    setQuery,
    selectedEmotion,
    setSelectedEmotion,
    selectedTemplate,
    setSelectedTemplate,
    onlyReread,
    setOnlyReread,
    filtersOpen,
    setFiltersOpen,
    filterTemplates,
    filteredResults,
    activeFilterCount,
    clearFilters,
  };
}
