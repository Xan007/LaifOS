import { useMemo, useState } from 'react';
import { FileText, Pin, Search, X } from 'lucide-react';
import type { Thought } from '@laifos/core';
import { getThoughtExcerpt, getThoughtHeadline, searchThoughts } from '../journal/thoughts/thoughtContent';

export function QuickThoughtsSearch({
  thoughts,
  onSelect,
}: {
  thoughts: readonly Thought[];
  onSelect: (id: string) => void;
}) {
  const [query, setQuery] = useState('');
  const trimmed = query.trim();
  const matches = useMemo(
    () => (trimmed ? searchThoughts(thoughts, trimmed).slice(0, 5) : []),
    [thoughts, trimmed],
  );

  if (thoughts.length === 0) return null;

  return (
    <div className="shrink-0 border-b border-[var(--line)] py-2">
      <div className="relative flex items-center">
        <Search size={13} className="pointer-events-none absolute left-2.5 text-[var(--ink-faint)]" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Buscar escritos por título, texto o posdata…"
          aria-label="Buscar escritos"
          className="h-8 w-full rounded-lg bg-[var(--bg-elevated)] pl-8 pr-7 text-xs text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
        />
        {query && (
          <button
            type="button"
            aria-label="Limpiar búsqueda de escritos"
            onClick={() => setQuery('')}
            className="absolute right-1.5 grid size-5 cursor-pointer place-items-center rounded text-[var(--ink-faint)] hover:text-[var(--ink)]"
          >
            <X size={12} />
          </button>
        )}
      </div>
      {trimmed && (
        <div role="list" aria-label="Escritos encontrados" className="mt-1.5 space-y-0.5">
          {matches.length === 0 ? (
            <p className="px-2 py-1 text-[11px] text-[var(--ink-faint)]">
              Sin escritos que coincidan con «{trimmed}».
            </p>
          ) : (
            matches.map((thought) => {
              const headline = getThoughtHeadline(thought, 64);
              const excerpt = getThoughtExcerpt(thought, 80);
              return (
                <button
                  key={thought.id}
                  type="button"
                  role="listitem"
                  onClick={() => {
                    setQuery('');
                    onSelect(thought.id);
                  }}
                  className="flex w-full cursor-pointer items-start gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-[var(--bg-inset)]"
                >
                  <FileText size={13} className="mt-0.5 shrink-0 text-[var(--ink-faint)]" />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-xs font-medium text-[var(--ink)]">
                      {thought.pinned && <Pin size={10} className="shrink-0 text-[var(--accent)]" />}
                      <span className="truncate">{headline}</span>
                    </span>
                    {excerpt && (
                      <span className="block truncate text-[11px] text-[var(--ink-soft)]">
                        {excerpt}
                      </span>
                    )}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
