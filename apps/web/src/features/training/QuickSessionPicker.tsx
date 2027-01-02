import { Plus, Search } from 'lucide-react';
import {
  QUICK_SESSION_PATTERNS,
  type CalisthenicsExercise,
  type QuickSessionPatternId,
} from '@laifos/core';
import { Input } from '../../components/ui/Controls';
import { triggerHaptic } from '../../lib/sound-haptics';

export function QuickSessionPicker({
  query,
  suggestions,
  trimmedQuery,
  exactExists,
  activeAdHocPattern,
  onQueryChange,
  onAddCatalog,
  onAddAdHoc,
  onChangeAdHocPattern,
}: {
  query: string;
  suggestions: readonly CalisthenicsExercise[];
  trimmedQuery: string;
  exactExists: boolean;
  activeAdHocPattern: QuickSessionPatternId;
  onQueryChange: (next: string) => void;
  onAddCatalog: (ex: CalisthenicsExercise) => void;
  onAddAdHoc: () => void;
  onChangeAdHocPattern: (pattern: QuickSessionPatternId) => void;
}) {
  return (
    <div className="space-y-2">
      <div className="relative">
        <Search size={14} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-faint)]" />
        <Input
          type="search" maxLength={120} aria-label="Buscar ejercicio"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder="Buscar o escribir ejercicio..."
          className="min-h-10 w-full rounded-xl bg-[var(--bg-inset)] pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
        />
      </div>

      {suggestions.length > 0 && (
        <div
          data-no-swipe="true"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {suggestions.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => onAddCatalog(ex)}
              className="tr-press inline-flex !min-h-9 !min-w-0 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
            >
              <Plus size={12} /> {ex.name}
            </button>
          ))}
        </div>
      )}

      {trimmedQuery && !exactExists && (
        <div className="space-y-2 border-y border-[var(--line)] py-2.5">
          <button
            type="button"
            onClick={onAddAdHoc}
            className="tr-press inline-flex !min-h-9 !min-w-0 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--accent)] px-3.5 text-xs font-medium text-[var(--accent-ink)]"
          >
            <Plus size={13} /> Usar &ldquo;{trimmedQuery}&rdquo;
          </button>
          <div
            data-no-swipe="true"
            className="flex items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="group"
            aria-label="Patrón muscular"
          >
            {QUICK_SESSION_PATTERNS.map((opt) => {
              const active = activeAdHocPattern === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    triggerHaptic('selection');
                    onChangeAdHocPattern(opt.id);
                  }}
                  className={`tr-press !min-h-8 !min-w-0 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[var(--ink)] text-[var(--bg-canvas)]'
                      : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
                  }`}
                >
                  {opt.labelEs}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
