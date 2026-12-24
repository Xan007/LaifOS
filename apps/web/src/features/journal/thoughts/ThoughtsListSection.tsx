import { AnimatePresence, motion } from 'motion/react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import type { Thought } from '@laifos/core';
import { IconButton } from '../../../components/ui/Controls';
import { springs, timing } from '../../../lib/motion';
import { getThoughtExcerpt, getThoughtHeadline } from './thoughtContent';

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
              placeholder="Buscar por título, frase o contenido..."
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
            const subline = getThoughtExcerpt(item) || item.readWhen?.trim() || '';
            return (
              <motion.button
                key={item.id}
                type="button"
                whileHover={reduced ? undefined : { x: 2 }}
                whileTap={reduced ? undefined : { scale: 0.99 }}
                transition={springs.snappy}
                onClick={() => onSelectThought(item.id)}
                className="group flex w-full cursor-pointer items-center justify-between gap-4 py-4 text-left"
              >
                <div className="min-w-0 flex-1 space-y-0.5">
                  <p className="truncate text-[15px] font-medium text-[var(--ink)]">{headline}</p>
                  {subline && subline !== headline && (
                    <p className="truncate text-sm text-[var(--ink-soft)]">{subline}</p>
                  )}
                </div>
                <ArrowUpRight
                  className="h-4 w-4 shrink-0 text-[var(--ink-faint)] opacity-0 transition-opacity group-hover:opacity-100"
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
