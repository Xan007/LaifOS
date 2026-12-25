import { useDeferredValue, useMemo, useState } from 'react';
import { ArrowLeft, ChevronRight, Plus, Search } from 'lucide-react';
import {
  MUSCLE_LABELS_ES,
  TRAINING_WIKI_CATEGORY_LABELS_ES,
  type CalisthenicsExercise,
  type TrainingWikiNote,
} from '@laifos/core';
import { Button, Input } from '../../components/ui/Controls';

export function TrainingMobileList({
  kind,
  exercises,
  notes,
  desktop = false,
  onSelectExercise,
  onSelectNote,
  onNewExercise,
  onNewNote,
  onBackToHome,
}: {
  kind: 'exercises' | 'notes';
  exercises: readonly CalisthenicsExercise[];
  notes: readonly TrainingWikiNote[];
  desktop?: boolean;
  onSelectExercise: (id: string) => void;
  onSelectNote: (id: string) => void;
  onNewExercise: () => void;
  onNewNote: () => void;
  onBackToHome: () => void;
}) {
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);

  const filteredExercises = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    if (!q) return exercises;
    return exercises.filter(
      (ex) =>
        ex.name.toLowerCase().includes(q) ||
        ex.primaryMuscles.some((m) => MUSCLE_LABELS_ES[m].toLowerCase().includes(q)),
    );
  }, [exercises, deferredQuery]);

  return (
    <div className={`space-y-4 pb-8 ${desktop ? 'mx-auto w-full max-w-2xl' : ''}`}>
      {!desktop && (
        <>
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-1 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            <ArrowLeft size={16} />
            <span>Entreno</span>
          </button>

          <header className="flex items-center justify-between gap-3">
            <h2 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]">
              {kind === 'exercises' ? 'Ejercicios' : 'Apuntes'}
            </h2>
            <Button
              type="button"
              variant="primary"
              onClick={kind === 'exercises' ? onNewExercise : onNewNote}
              className="inline-flex min-h-9 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 text-xs font-medium"
            >
              <Plus size={14} />
              {kind === 'exercises' ? 'Nuevo' : 'Nuevo apunte'}
            </Button>
          </header>
        </>
      )}

      {kind === 'exercises' ? (
        <>
          <div className="relative">
            <Search
              size={14}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[var(--ink-faint)]"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar ejercicio o músculo"
              className="min-h-10 w-full rounded-xl bg-[var(--bg-inset)] pr-3 pl-9 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)]"
            />
          </div>

          {filteredExercises.length === 0 ? (
            <p className="py-10 text-center text-sm text-[var(--ink-faint)]">
              No hay ejercicios que coincidan.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
              {filteredExercises.map((ex) => (
                <li key={ex.id}>
                  <button
                    type="button"
                    onClick={() => onSelectExercise(ex.id)}
                    className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--ink)]">{ex.name}</p>
                      <p className="truncate text-xs text-[var(--ink-faint)]">
                        {ex.primaryMuscles.length
                          ? ex.primaryMuscles.map((m) => MUSCLE_LABELS_ES[m]).join(', ')
                          : ex.mode === 'hold'
                            ? 'Por tiempo'
                            : 'Repeticiones'}
                      </p>
                    </div>
                    <ChevronRight size={16} className="shrink-0 text-[var(--ink-faint)]" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : notes.length === 0 ? (
        <p className="py-10 text-center text-sm text-[var(--ink-faint)]">
          Crea tu primer apunte para guardar lo que vas aprendiendo.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {notes.map((note) => (
            <li key={note.id}>
              <button
                type="button"
                onClick={() => onSelectNote(note.id)}
                className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 py-2.5 text-left"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-[var(--ink)]">{note.title}</p>
                  <p className="truncate text-xs text-[var(--ink-faint)]">
                    {TRAINING_WIKI_CATEGORY_LABELS_ES[note.category]}
                  </p>
                </div>
                <ChevronRight size={16} className="shrink-0 text-[var(--ink-faint)]" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
