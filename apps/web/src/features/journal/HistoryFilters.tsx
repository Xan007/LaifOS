import { Chip, Button } from '../../components/ui/Controls';
import { Sheet } from '../../components/ui/Sheet';
import { Bookmark, Check } from 'lucide-react';
import { type JournalEmotion } from './journal';
import { type useHistoryFilters } from './hooks/useHistoryFilters';

export function HistoryFilters({
  state,
  emotions,
}: {
  state: ReturnType<typeof useHistoryFilters>;
  emotions: JournalEmotion[];
}) {
  const {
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
  } = state;
  return (
    <Sheet heading="Filtros" closeLabel="Cerrar filtros"
      open={filtersOpen}
      onClose={() => setFiltersOpen(false)}
      size="sm"
      label="Filtros del diario"
      footer={(
        <div className="app-sheet-actions">
          <Button
            type="button"
            variant="quiet"
            onClick={clearFilters}
            disabled={activeFilterCount === 0}
            className="app-sheet-actions-start disabled:cursor-not-allowed disabled:opacity-40"
          >
            Limpiar
          </Button>
          <Button
            type="button"
            variant="primary"
            onClick={() => setFiltersOpen(false)}
          >
            Ver ({filteredResults.length})
          </Button>
        </div>
      )}
    >
      <div className="space-y-5">
        {/* Emotion filter (monochrome neutral style) */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-[var(--ink-soft)]">Emoción</span>
          <div className="flex flex-wrap gap-1.5">
            <Chip
              type="button"
              onClick={() => setSelectedEmotion(null)}
              aria-pressed={selectedEmotion === null}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs transition-colors ${
                selectedEmotion === null
                  ? 'bg-[var(--ink)] font-medium text-[var(--bg-canvas)]'
                  : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              Todas
            </Chip>
            {emotions.map((emotion) => {
              const active = selectedEmotion === emotion.id;
              return (
                <Chip
                  key={emotion.id}
                  type="button"
                  onClick={() => setSelectedEmotion((prev) => (prev === emotion.id ? null : emotion.id))}
                  aria-pressed={active}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs transition-colors ${
                    active
                      ? 'bg-[var(--ink)] font-medium text-[var(--bg-canvas)]'
                      : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  {emotion.label}
                </Chip>
              );
            })}
          </div>
        </div>

        {/* Template filter */}
        <div className="space-y-2">
          <span className="text-xs font-medium text-[var(--ink-soft)]">Plantilla</span>
          <div className="flex flex-wrap gap-1.5">
            <Chip
              type="button"
              onClick={() => setSelectedTemplate('all')}
              aria-pressed={selectedTemplate === 'all'}
              className={`cursor-pointer rounded-full px-3 py-1 text-xs transition-colors ${
                selectedTemplate === 'all'
                  ? 'bg-[var(--ink)] font-medium text-[var(--bg-canvas)]'
                  : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              Todas
            </Chip>
            {filterTemplates.map((tpl) => {
              const active = selectedTemplate === tpl.id;
              return (
                <Chip
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedTemplate((prev) => (prev === tpl.id ? 'all' : tpl.id))}
                  aria-pressed={active}
                  className={`cursor-pointer rounded-full px-3 py-1 text-xs transition-colors ${
                    active
                      ? 'bg-[var(--ink)] font-medium text-[var(--bg-canvas)]'
                      : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  {tpl.shortLabel}
                </Chip>
              );
            })}
          </div>
        </div>

        {/* For reread toggle */}
        <div className="border-t border-[var(--line)] pt-3">
          <Button
            type="button"
            role="checkbox"
            aria-checked={onlyReread}
            onClick={() => setOnlyReread((v) => !v)}
            className="flex w-full cursor-pointer items-center justify-between rounded-lg py-1 text-left text-xs text-[var(--ink)]"
          >
            <span className="flex items-center gap-2">
              <Bookmark
                className={`h-3.5 w-3.5 ${
                  onlyReread ? 'fill-current text-[var(--accent)]' : 'text-[var(--ink-soft)]'
                }`}
              />
              <span>Solo entradas para releer</span>
            </span>
            <span
              className={`flex h-4 w-4 items-center justify-center rounded transition-colors ${
                onlyReread
                  ? 'bg-[var(--ink)] text-[var(--bg-canvas)]'
                  : 'border border-[var(--line)] bg-[var(--bg-canvas)]'
              }`}
            >
              {onlyReread && <Check className="h-3 w-3" strokeWidth={2.5} />}
            </span>
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
