import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Pin, Search, X } from 'lucide-react';
import type { Thought } from '@laifos/core';
import { IconButton } from '../../../components/ui/Controls';
import { springs, timing } from '../../../lib/motion';
import { formatThoughtDate, getThoughtExcerpt, getThoughtHeadline } from './thoughtContent';

export function ThoughtsListSection({
  filtered,
  hasHelpful,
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
  listSort: 'all' | 'helpful';
  setListSort: (next: 'all' | 'helpful') => void;
  searchOpen: boolean;
  setSearchOpen: (next: boolean) => void;
  query: string;
  setQuery: (next: string) => void;
  reduced: boolean | null;
  onSelectThought: (id: string) => void;
}) {
  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <h2 className="text-sm font-medium text-[var(--ink)]">Tus escritos</h2>
          {hasHelpful && (
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                aria-pressed={listSort === 'all'}
                onClick={() => setListSort('all')}
                className={`cursor-pointer transition-colors ${
                  listSort === 'all' ? 'font-medium text-[var(--ink)]' : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'
                }`}
              >
                Todos
              </button>
              <button
                type="button"
                aria-pressed={listSort === 'helpful'}
                onClick={() => setListSort('helpful')}
                className={`cursor-pointer transition-colors ${
                  listSort === 'helpful' ? 'font-medium text-[var(--ink)]' : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'
                }`}
              >
                Más útiles
              </button>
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
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={timing.quick}
            className="overflow-hidden"
          >
            <input
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar por título, contenido o posdata..."
              aria-label="Buscar en tus escritos"
              autoFocus
              className="mb-2 w-full rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3.5 py-2.5 text-base text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:outline-none sm:py-2 sm:text-sm"
            />
          </motion.div>
        )}
      </AnimatePresence>

      {filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--ink-soft)]">
          No hay escritos que coincidan con esa búsqueda.
        </p>
      ) : (
        <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {filtered.map((item) => {
            const headline = getThoughtHeadline(item);
            const subline = getThoughtExcerpt(item);
            const dateLabel = formatThoughtDate(item.updatedAt || item.createdAt);
            const postscriptsCount = item.postscripts?.length ?? 0;
            const visibleTopics = (item.topics ?? []).slice(0, 3);

            return (
              <motion.button
                key={item.id}
                type="button"
                whileHover={reduced ? undefined : { x: 2 }}
                whileTap={reduced ? undefined : { scale: 0.99 }}
                transition={springs.snappy}
                onClick={() => onSelectThought(item.id)}
                className="group flex w-full cursor-pointer items-start justify-between gap-4 py-4 text-left"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-[15px] font-medium text-[var(--ink)] transition-colors group-hover:text-[var(--accent)]">
                      {headline}
                    </p>
                    {item.pinned && (
                      <Pin
                        size={12}
                        aria-label="Fijado"
                        className="shrink-0 text-[var(--accent)]"
                      />
                    )}
                  </div>

                  {subline && subline !== headline && (
                    <p className="line-clamp-2 text-sm leading-relaxed text-[var(--ink-soft)]">
                      {subline}
                    </p>
                  )}

                  {(dateLabel || postscriptsCount > 0 || visibleTopics.length > 0) && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-[var(--ink-faint)]">
                      {dateLabel && <span className="tabular-nums">{dateLabel}</span>}
                      {postscriptsCount > 0 && (
                        <span className="tabular-nums">
                          {postscriptsCount === 1 ? '1 posdata' : `${postscriptsCount} posdatas`}
                        </span>
                      )}
                      {visibleTopics.map((topic) => (
                        <span
                          key={topic}
                          className="rounded-full bg-[var(--bg-inset)] px-2 py-0.5 text-[10px] text-[var(--ink-soft)]"
                        >
                          {topic}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <ArrowUpRight
                  className="mt-1 h-4 w-4 shrink-0 text-[var(--ink-faint)] opacity-0 transition-opacity group-hover:opacity-100"
                  aria-hidden="true"
                />
              </motion.button>
            );
          })}
        </div>
      )}
    </section>
  );
}
