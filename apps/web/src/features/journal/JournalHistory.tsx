import { springs } from '../../lib/motion';
import type { HistoryViewMode, SearchMode, JournalHistoryProps } from './types';
import { SearchInput, IconButton, Button, SegmentedControl, Chip } from '../../components/ui/Controls';
import { motion } from 'motion/react';
import {
  LayoutGrid,
  List,
  Maximize2,
  Minimize2,
  Search,
  Shuffle,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useHistoryFilters } from './hooks/useHistoryFilters';
import { HistoryResults } from './HistoryResults';
import { HistoryFilters } from './HistoryFilters';

export function JournalHistory(props: JournalHistoryProps) {
  const {
    entries,
    emotions,
    templates,
    viewMode,
    onChangeViewMode,
    expanded = false,
    onToggleExpanded,
    onPickRandom,
  } = props;
  const state = useHistoryFilters(entries, emotions, templates);
  const {
    searchMode,
    setSearchMode,
    query,
    setQuery,
    filtersOpen,
    setFiltersOpen,
    filteredResults,
    activeFilterCount,
  } = state;
  return (
    <div className="flex h-full flex-col">
      {/* Row 1: Title + desktop expand toggle */}
      <div className="mb-3 hidden min-h-11 items-center justify-between gap-4 lg:flex">
        <h1 className="text-sm font-semibold text-[var(--ink)]">Historial</h1>

        {onToggleExpanded && (
          <IconButton
            type="button"
            onClick={onToggleExpanded}
            title={expanded ? 'Volver a vista dividida' : 'Expandir historial'}
            aria-label={expanded ? 'Volver a vista dividida' : 'Expandir historial'}
            className="hidden h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)] lg:inline-flex"
          >
            {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </IconButton>
        )}
      </div>

      {/* Row 2: Single search input with integrated Texto | IA selector */}
      <div className="pb-2.5">
        <div className="flex items-center gap-1.5 rounded-[var(--radius-inner)] border border-[var(--line)] bg-[var(--bg-elevated)] py-1 pl-2.5 pr-1">
          <Search className="h-3.5 w-3.5 shrink-0 text-[var(--ink-faint)]" />
          <SearchInput
            type="text"
            value={query}
            onValueChange={setQuery}
            placeholder={searchMode === 'semantic' ? 'Buscar por idea...' : 'Buscar entradas…'}
            aria-label="Buscar en tus entradas"
            className="min-w-0 flex-1 bg-transparent py-1 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:text-sm"
          />
          {query && (
            <IconButton
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpiar búsqueda"
              className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-faint)] hover:text-[var(--ink)]"
            >
              <X className="h-3 w-3" />
            </IconButton>
          )}
          <SegmentedControl
            aria-label="Modo de búsqueda"
            className="inline-flex shrink-0 items-center rounded-lg bg-[var(--bg-inset)] p-0.5"
          >
            {(
              [
                { id: 'text', label: 'Texto' },
                { id: 'semantic', label: 'IA' },
              ] as { id: SearchMode; label: string }[]
            ).map((item) => {
              const active = searchMode === item.id;
              return (
                <Chip
                  key={item.id}
                  type="button"
                  onClick={() => setSearchMode(item.id)}
                  aria-pressed={active}
                  className={`relative cursor-pointer whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-medium transition-colors ${
                    active ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)] hover:text-[var(--ink)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="journal-search-mode-pill"
                      transition={springs.snappy}
                      className="absolute inset-0 rounded-md bg-[var(--bg-elevated)]"
                    />
                  )}
                  <span className="relative z-10">{item.label}</span>
                </Chip>
              );
            })}
          </SegmentedControl>
        </div>
      </div>

      {/* Row 3: Only 3 clean controls (Al azar, Filtros, Lista | Grid) */}
      <div className="flex items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-2">
          <Button
            type="button"
            disabled={!filteredResults.length}
            onClick={() => onPickRandom(filteredResults.map(({ entry }) => entry))}
            title="Abrir una entrada al azar"
            className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
          >
            <Shuffle className="h-3.5 w-3.5 shrink-0" />
            <span>Al azar</span>
          </Button>

          <Button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            className={`relative inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs transition-colors ${
              activeFilterCount > 0 || filtersOpen
                ? 'bg-[var(--bg-elevated)] font-medium text-[var(--ink)]'
                : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span>Filtros</span>
            {activeFilterCount > 0 && (
              <span
                aria-label={`${activeFilterCount} filtro(s) activo(s)`}
                className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]"
              />
            )}
          </Button>
        </div>

        {/* Lista | Grid view toggle */}
        <SegmentedControl
          aria-label="Vista del historial"
          className="inline-flex shrink-0 items-center rounded-full bg-[var(--bg-inset)] p-0.5"
        >
          {(
            [
              { id: 'list', label: 'Vista lista', icon: List },
              { id: 'grid', label: 'Vista cuadrícula', icon: LayoutGrid },
            ] as { id: HistoryViewMode; label: string; icon: typeof List }[]
          ).map((item) => {
            const active = viewMode === item.id;
            const Icon = item.icon;
            return (
              <IconButton
                key={item.id}
                type="button"
                onClick={() => onChangeViewMode(item.id)}
                aria-label={item.label}
                aria-pressed={active}
                title={item.label}
                className={`relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full transition-colors ${
                  active ? 'text-[var(--ink)]' : 'text-[var(--ink-faint)] hover:text-[var(--ink)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="journal-view-mode-pill"
                    transition={springs.snappy}
                    className="absolute inset-0 rounded-full bg-[var(--bg-elevated)]"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5" />
              </IconButton>
            );
          })}
        </SegmentedControl>
      </div>

      {/* Subtle hint when semantic search is active with empty query */}
      {searchMode === 'semantic' && query.trim() === '' && (
        <p className="pb-2.5 text-xs text-[var(--ink-soft)]">
          Prueba con «dormir» o «calma». Búsqueda simulada en este dispositivo.
        </p>
      )}

      <HistoryResults {...{ state, props }} />
      <HistoryFilters {...{ state, emotions }} />
    </div>
  );
}
