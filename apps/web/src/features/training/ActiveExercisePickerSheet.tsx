import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { CalisthenicsExercise, WorkoutKind } from '@laifos/core';
import { Input } from '../../components/ui/Controls';
import { TrainingSheet } from './TrainingSheet';

export function ActiveExercisePickerSheet({
  exercises,
  onPick,
  onQuickCreate,
  onClose,
}: {
  exercises: readonly CalisthenicsExercise[];
  onPick: (ex: CalisthenicsExercise) => void;
  onQuickCreate?: (name: string, kind?: WorkoutKind) => CalisthenicsExercise;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return exercises.slice(0, 18);
    return exercises
      .filter((e) => e.name.toLowerCase().includes(q) || (e.alias?.toLowerCase().includes(q) ?? false))
      .slice(0, 18);
  }, [exercises, query]);

  const exactExists = query.trim()
    ? exercises.some((e) => e.name.toLowerCase() === query.trim().toLowerCase())
    : true;

  return (
    <TrainingSheet title="Agregar ejercicio hoy" close={onClose} size="sm">
      <div className="training-scope space-y-3">
        <div className="relative">
          <Search
            size={14}
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-faint)]"
          />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar ejercicio..."
            autoFocus
            className="min-h-10 w-full rounded-xl bg-[var(--bg-inset)] pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
          />
        </div>

        <ul className="max-h-72 divide-y divide-[var(--line)] overflow-y-auto">
          {filtered.map((ex) => (
            <li key={ex.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(ex);
                  onClose();
                }}
                className="flex w-full cursor-pointer items-center justify-between gap-2 py-2.5 text-left text-sm text-[var(--ink)] hover:opacity-80"
              >
                <span className="truncate">{ex.name}</span>
                <Plus size={14} className="shrink-0 text-[var(--ink-faint)]" />
              </button>
            </li>
          ))}
        </ul>

        {query.trim() && !exactExists && onQuickCreate && (
          <button
            type="button"
            onClick={() => {
              const created = onQuickCreate(query.trim(), 'strength');
              onPick(created);
              onClose();
            }}
            className="tr-press flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[var(--accent)] px-4 text-xs font-medium text-[var(--accent-ink)]"
          >
            <Plus size={13} /> Crear y agregar &ldquo;{query.trim()}&rdquo;
          </button>
        )}

        {filtered.length === 0 && !onQuickCreate && (
          <p className="py-4 text-center text-xs text-[var(--ink-faint)]">
            No se encontraron ejercicios.
          </p>
        )}
      </div>
    </TrainingSheet>
  );
}
