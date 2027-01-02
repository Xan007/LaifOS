import { useLayoutEffect, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronRight, Plus, Search } from 'lucide-react';
import {
  normalizeExerciseText, TRAINING_WIKI_CATEGORY_LABELS_ES,
  type CalisthenicsExercise,
  type TrainingWikiNote,
} from '@laifos/core';
import { Button, SearchInput } from '../../components/ui/Controls';
import { ExerciseLibrary } from './ExerciseLibrary';
import { TrainingLessons } from './TrainingLessons';
import type { TrainingAiContext } from './types';

export function TrainingMobileList({
  kind,
  exercises,
  notes,
  desktop = false, embedded = false, saveExercise, bodyModel, ai, openGuide = false,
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
  embedded?: boolean;
  ai?: TrainingAiContext;
  bodyModel?: 'male' | 'female';
  openGuide?: boolean;
  saveExercise?: (exercise: CalisthenicsExercise) => void;
  onSelectExercise: (id: string) => void;
  onSelectNote: (id: string) => void;
  onNewExercise: () => void;
  onNewNote: () => void;
  onBackToHome: () => void;
}) {
  const [query, setQuery] = useState('');
  const filtered = notes.filter(note => normalizeExerciseText(
    note.title + ' ' + TRAINING_WIKI_CATEGORY_LABELS_ES[note.category],
  ).includes(normalizeExerciseText(query)));
  const returnTarget = useRef<HTMLButtonElement | null>(null);
  // Activity reconnects layout effects when the list becomes visible again.
  useLayoutEffect(() => {
    const button = returnTarget.current;
    returnTarget.current = null;
    if (!button?.isConnected) return;
    button.focus({ preventScroll: true });
    button.scrollIntoView({ block: 'center' });
  }, []);

  const openExercise = (id: string) => {
    const focused = document.activeElement;
    returnTarget.current = focused instanceof HTMLButtonElement ? focused : null;
    onSelectExercise(id);
  };

  const desktopWidth = desktop ? (kind === 'exercises' ? 'w-full' : 'mx-auto w-full max-w-2xl') : '';
  return (
    <div className={`space-y-5 pb-8 ${desktopWidth}`}>
      {!desktop && !embedded && (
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

      {kind === 'notes' && notes.length > 0 && (
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-soft)]" />
          <SearchInput type="search" aria-label="Buscar apunte" placeholder="Buscar por título o tema"
            value={query} onValueChange={setQuery}
            className="min-h-11 w-full rounded-full bg-[var(--bg-inset)] pl-10 pr-3 text-sm" />
        </div>
      )}
      {kind === 'notes' && !query && (openGuide ? <TrainingLessons ai={ai} bodyModel={bodyModel} defaultOpenFirst /> :
        <details className="tr-disclosure group">
          <summary className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
            <BookOpen size={18} className="text-[var(--accent)]" /> ¿Por dónde empiezo?
            <ChevronRight size={16} className="ml-auto text-[var(--ink-soft)] group-open:rotate-90" />
          </summary>
          <TrainingLessons ai={ai} bodyModel={bodyModel} />
        </details>)}
      {kind === 'exercises' ? (
        <ExerciseLibrary exercises={exercises} onSelect={openExercise} save={saveExercise} bodyModel={bodyModel} />
      ) : notes.length === 0 ? (
        <p className="py-10 text-center text-sm text-[var(--ink-faint)]">
          Crea tu primer apunte para guardar lo que vas aprendiendo.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
          {!filtered.length && <li className="py-6 text-sm text-[var(--ink-soft)]">No encontré ese apunte.</li>}
          {filtered.map((note) => (
            <li key={note.id}>
              <button
                type="button"
                onClick={() => { returnTarget.current = document.activeElement as HTMLButtonElement; onSelectNote(note.id); }}
                className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 rounded-xl py-3 text-left hover:text-[var(--accent)]"
              >
                <div className="min-w-0">
                  <p className="break-words text-base font-medium text-[var(--ink)]">{note.title}</p>
                  <p className="mt-1 text-xs text-[var(--ink-soft)]">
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
