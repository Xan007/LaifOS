import { useLayoutEffect, useRef } from 'react';
import { ArrowLeft, ChevronRight, Plus } from 'lucide-react';
import {
  TRAINING_WIKI_CATEGORY_LABELS_ES,
  type CalisthenicsExercise,
  type TrainingWikiNote,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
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

      {kind === 'notes' && (openGuide ? <TrainingLessons ai={ai} bodyModel={bodyModel} defaultOpenFirst /> :
        <details>
          <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">¿Por dónde empiezo?</summary>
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
