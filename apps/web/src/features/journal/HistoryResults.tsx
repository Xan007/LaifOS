import { useEffect, useRef } from 'react';
import { arrive, hover } from '../../lib/motion';
import { Button } from '../../components/ui/Controls';
import { type JournalHistoryProps } from './types';
import { formatEntryDateShort, stripHtml } from './journal';
import { type useHistoryFilters } from './hooks/useHistoryFilters';

export function HistoryResults({
  state,
  props: { entries, selectedId, dark, viewMode, expanded = false, onSelectEntry },
}: {
  state: ReturnType<typeof useHistoryFilters>;
  props: JournalHistoryProps;
}) {
  const { query, setQuery, filteredResults, activeFilterCount, clearFilters } = state;
  const labels = new Map<string, number>();
  for (const entry of entries) labels.set(entry.date, (labels.get(entry.date) ?? 0) + 1);
  const year = String(new Date().getFullYear());
  function historyDate(entry: JournalHistoryProps['entries'][number]) {
    const parts = [formatEntryDateShort(entry.date)];
    if (!entry.date.startsWith(year)) parts.push(entry.date.slice(0, 4));
    if (entry.createdAt && (labels.get(entry.date) ?? 0) > 1) {
      parts.push(new Date(entry.createdAt).toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }));
    }
    return parts.join(' ');
  }
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const container = list.current;
    const active = container?.querySelector<HTMLElement>('[aria-current="true"]');
    if (!container || !active || expanded || container.scrollHeight <= container.clientHeight) return;
    const rect = container.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.top < rect.top) container.scrollTop += item.top - rect.top;
    else if (item.bottom > rect.bottom) container.scrollTop += item.bottom - rect.bottom;
  }, [selectedId, expanded, viewMode]);
  return (
    <div ref={list} className={'flex-1 border-t border-[var(--line)] pt-3 ' +
      (expanded ? '' : 'lg:max-h-[max(20rem,calc(100dvh-20rem))] lg:overflow-y-auto lg:overscroll-contain lg:[scrollbar-width:none]')}>
      {filteredResults.length === 0 ? (
        <div className="space-y-2 py-10 text-center">
          <p className="text-xs text-[var(--ink-soft)]">{entries.length ? 'No hay entradas con esos filtros.' : 'Aún no hay entradas.'}</p>
          {(activeFilterCount > 0 || query.trim()) && (
            <Button
              type="button"
              onClick={() => {
                clearFilters();
                setQuery('');
              }}
              className="cursor-pointer rounded-full bg-[var(--bg-elevated)] px-3 py-1.5 text-[11px] font-medium text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
            >
              Limpiar búsqueda y filtros
            </Button>
          )}
        </div>
      ) : viewMode === 'list' ? (
        /* Calm List View: title, short date, optional sticker, faint cover behind */
        <div className="space-y-2">
          {filteredResults.map(({ entry }, index) => {
            const active = selectedId === entry.id;

            return (
              <Button
                {...arrive(index, 6)}
                layout="position"
                layoutDependency={viewMode + expanded}
                whileHover={hover.list}
                key={entry.id}
                type="button"
                aria-current={active ? 'true' : undefined}
                onClick={() => onSelectEntry(entry.id)}
                className={`group relative flex w-full cursor-pointer items-center gap-3 overflow-hidden rounded-[var(--radius-inner)] border px-3 py-3.5 text-left transition-colors ${
                  active
                    ? 'border-[var(--accent)]/40 bg-[var(--bg-elevated)]'
                    : 'border-[var(--line)] bg-[var(--bg-elevated)]/45 hover:bg-[var(--bg-elevated)]/80'
                }`}
              >
                {/* Faint cover image running softly behind the row */}
                {entry.coverUrl && (
                  <>
                    <img
                      src={entry.coverUrl}
                      alt=""
                      aria-hidden="true"
                      className={`pointer-events-none absolute inset-0 h-full w-full object-cover transition-opacity ${
                        dark
                          ? active
                            ? 'opacity-55'
                            : 'opacity-40 group-hover:opacity-50'
                          : active
                            ? 'opacity-40'
                            : 'opacity-30 group-hover:opacity-40'
                      }`}
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background: dark
                          ? 'linear-gradient(90deg, oklch(0.16 0.012 var(--hue-a) / 0.88) 0%, oklch(0.16 0.012 var(--hue-a) / 0.64) 65%, oklch(0.16 0.012 var(--hue-a) / 0.42) 100%)'
                          : 'linear-gradient(90deg, oklch(0.95 0.012 var(--hue-a) / 0.92) 0%, oklch(0.95 0.012 var(--hue-a) / 0.72) 65%, oklch(0.95 0.012 var(--hue-a) / 0.48) 100%)',
                      }}
                    />
                  </>
                )}

                {/* Left sticker thumbnail (if set) */}
                {entry.stickerUrl && (
                  <div className="relative z-10 h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--bg-canvas)]">
                    <img src={entry.stickerUrl} alt="" className="h-full w-full object-cover" />
                  </div>
                )}

                {/* Minimal copy: title + short date only */}
                <div className="relative z-10 min-w-0 flex-1 space-y-0.5">
                  <div className="flex flex-col items-start gap-1">
                    <span
                      className={`line-clamp-2 text-sm leading-snug tracking-[-0.01em] ${
                        active ? 'font-semibold text-[var(--ink)]' : 'font-medium text-[var(--ink)]'
                      }`}
                    >
                      {entry.title.trim() || 'Sin título'}
                    </span>

                    <div className="flex shrink-0 items-center gap-1 text-xs text-[var(--ink-soft)]">
                      <span className="tabular-nums">{historyDate(entry)}</span>
                    </div>
                  </div>
                </div>
              </Button>
            );
          })}
        </div>
      ) : (
        /* Calm Grid View: cover (if set), title, short date, 2-line excerpt */
        <div className={`grid gap-3 ${expanded ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-2'}`}>
          {filteredResults.map(({ entry }, index) => {
            const active = selectedId === entry.id;
            const excerpt =
              stripHtml(entry.contentHtml.replace(/<h[12][^>]*>.*?<\/h[12]>/gi, ' ')) ||
              stripHtml(entry.contentHtml);

            return (
              <Button
                {...arrive(index, 6)}
                layout="position"
                layoutDependency={viewMode + expanded}
                whileHover={hover.grid}
                key={entry.id}
                type="button"
                aria-current={active ? 'true' : undefined}
                onClick={() => onSelectEntry(entry.id)}
                className={`group flex cursor-pointer flex-col overflow-hidden rounded-[var(--radius-inner)] border text-left transition-colors ${
                  active
                    ? 'border-[var(--accent)]/45 bg-[var(--bg-elevated)]'
                    : 'border-[var(--line)] bg-[var(--bg-elevated)]/60 hover:bg-[var(--bg-elevated)]'
                }`}
              >
                {/* Visual header */}
                {entry.coverUrl ? (
                  <div className="relative aspect-[16/10] w-full overflow-hidden bg-[var(--bg-inset)]">
                    <img
                      src={entry.coverUrl}
                      alt=""
                      className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-10"
                      style={{
                        background: 'linear-gradient(to bottom, transparent 0%, var(--bg-elevated) 100%)',
                      }}
                    />
                  </div>
                ) : entry.stickerUrl ? (
                  <div className="relative flex aspect-[16/10] w-full items-center justify-center bg-[var(--bg-inset)]/70">
                    <img
                      src={entry.stickerUrl}
                      alt=""
                      className="h-11 w-11 rounded-xl border border-[var(--line)] object-cover"
                    />
                  </div>
                ) : null}

                {/* Card body: title + date + brief 2-line excerpt */}
                <div className="flex w-full flex-1 flex-col gap-1 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="line-clamp-2 text-sm font-semibold leading-snug tracking-[-0.01em] text-[var(--ink)]">
                      {entry.title.trim() || 'Sin título'}
                    </span>
                  </div>

                  <span className="tabular-nums text-xs text-[var(--ink-soft)]">
                    {historyDate(entry)}
                  </span>

                  {excerpt && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--ink-soft)]">
                      {excerpt}
                    </p>
                  )}
                </div>
              </Button>
            );
          })}
        </div>
      )}
    </div>
  );
}
