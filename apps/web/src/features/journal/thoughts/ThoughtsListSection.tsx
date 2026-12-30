import { AnimatePresence, motion } from 'motion/react';
import { Bookmark, EyeOff, Pin, Search, X } from 'lucide-react';
import type { Thought } from '@laifos/core';
import { IconButton, Input } from '../../../components/ui/Controls';
import { timing } from '../../../lib/motion';
import { formatThoughtDate, getThoughtHeadline } from './thoughtContent';
import type { ThoughtsListFilter } from './useThoughtsListState';

export function ThoughtsListSection({
  filtered,
  hasHelpful,
  hasUntilReady = false,
  listSort,
  setListSort,
  searchOpen,
  setSearchOpen,
  query,
  setQuery,
  reduced,
  onSelectThought,
}: {
  filtered: readonly Thought[];
  hasHelpful: boolean;
  hasUntilReady?: boolean;
  listSort: ThoughtsListFilter;
  setListSort: (next: ThoughtsListFilter) => void;
  searchOpen: boolean;
  setSearchOpen: (next: boolean) => void;
  query: string;
  setQuery: (next: string) => void;
  reduced: boolean | null;
  onSelectThought: (id: string) => void;
}) {
  const showFilters = hasHelpful || hasUntilReady;

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-0">
          {!showFilters && <h2 className="text-sm font-medium text-[var(--ink-soft)]">Escritos</h2>}
          {showFilters && (
            <div className="flex items-center gap-4 text-xs">
              {(['all', 'untilReady', 'helpful'] as const).map(filter => {
                if (filter === 'untilReady' && !hasUntilReady || filter === 'helpful' && !hasHelpful) return null;
                return (
                  <button key={filter} type="button" aria-pressed={listSort === filter}
                    onClick={() => setListSort(filter)}
                    className="min-h-10 cursor-pointer text-[var(--ink-soft)] underline-offset-8 hover:text-[var(--ink)] aria-pressed:text-[var(--ink)] aria-pressed:underline">
                    {filter === 'all' ? 'Todos' : filter === 'untilReady' ? 'A mano' : 'Más útiles'}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <IconButton
          type="button"
          aria-label={searchOpen ? 'Cerrar búsqueda' : 'Buscar en tus escritos'}
          onClick={() => {
            if (searchOpen) {
              setQuery('');
              setSearchOpen(false);
            } else {
              setSearchOpen(true);
            }
          }}
          className="inline-flex size-11 items-center justify-center rounded-full text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)] sm:size-8"
        >
          {searchOpen ? <X className="h-4 w-4" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
        </IconButton>
      </div>

      <AnimatePresence initial={false}>
        {searchOpen && (
          <motion.div
            initial={reduced ? { opacity: 0 } : { opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: -5 }}
            transition={timing.quick}
            className="overflow-hidden"
          >
            <Input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar en escritos"
              aria-label="Buscar en tus escritos"
              autoFocus
              className="mb-1 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] sm:py-2 sm:text-sm"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--ink-soft)]">
          Sin resultados.
        </p>
      ) : (
        <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {filtered.map((item) => {
            const headline = getThoughtHeadline(item);
            const dateLabel = formatThoughtDate(item.updatedAt || item.createdAt);
            const postscriptsCount = item.postscripts?.length ?? 0;
            const visibleTopics = (item.topics ?? []).slice(0, 3);
            const modeLabel =
              item.rereadMode === 'untilReady'
                ? 'A mano hasta superarlo'
                : item.rereadMode === 'manual'
                  ? 'Solo manual'
                  : null;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectThought(item.id)}
                title={[modeLabel, ...visibleTopics, postscriptsCount ? `${postscriptsCount} posdata${postscriptsCount === 1 ? '' : 's'}` : ''].filter(Boolean).join(', ')}
                className="group flex min-h-14 w-full cursor-pointer items-center gap-3 py-3 text-left"
              >
                {item.rereadMode === 'untilReady' ? (
                  <Bookmark size={15} aria-label="A mano hasta superarlo" className="shrink-0 text-[var(--accent)]" />
                ) : item.rereadMode === 'manual' ? (
                  <EyeOff size={15} aria-label="Solo manual" className="shrink-0 text-[var(--ink-soft)]" />
                ) : item.pinned && <Pin size={14} aria-label="Fijado" className="shrink-0 text-[var(--accent)]" />}
                <span className="flex-1 truncate text-[15px] text-[var(--ink)] group-hover:text-[var(--accent)]">{headline}</span>
                <span className="shrink-0 text-xs tabular-nums text-[var(--ink-faint)]">{dateLabel}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
