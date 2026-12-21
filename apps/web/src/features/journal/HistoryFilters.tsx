import { IconButton, Chip, Button } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import { Bookmark, Check, X } from 'lucide-react';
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
    <Modal
      open={filtersOpen}
      onClose={() => setFiltersOpen(false)}
      compact
      size="sm"
      label="Filtros del diario"
    >
      <div data-sheet-grip className="mx-auto mb-3 h-1 w-10 rounded-full bg-[var(--line)] sm:hidden" />

      <div data-sheet-grip className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold tracking-[-0.015em] text-[var(--ink)]">Filtros</h2>
        <IconButton
          type="button"
          onClick={() => setFiltersOpen(false)}
          aria-label="Cerrar filtros"
          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          <X className="h-4 w-4" />
        </IconButton>
      </div>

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

      {/* Footer */}
      <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
        <Button
          type="button"
          onClick={clearFilters}
          disabled={activeFilterCount === 0}
          className="cursor-pointer rounded-full px-3 py-1.5 text-xs text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          Limpiar
        </Button>
        <Button
          type="button"
          onClick={() => setFiltersOpen(false)}
          className="cursor-pointer rounded-full bg-[var(--accent)] px-4 py-1.5 text-xs font-medium text-[var(--accent-ink)] hover:opacity-90"
        >
          Ver ({filteredResults.length})
        </Button>
      </div>
    </Modal>
  );
}
