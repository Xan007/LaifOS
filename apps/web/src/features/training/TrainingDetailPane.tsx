import { lazy, Suspense } from 'react';
import type { CalisthenicsExercise, TrainingMediaLink, TrainingWikiNote } from '@laifos/core';
import { Skeleton } from '../../components/ui/Skeleton';
import type { TrainingSidebarSection } from './TrainingSidebar';
import type { TrainingStore } from './types';

const ExerciseDetailView = lazy(() =>
  import('./ExerciseDetailView').then((m) => ({ default: m.ExerciseDetailView })),
);
const WikiReadView = lazy(() => import('./WikiReadView').then((m) => ({ default: m.WikiReadView })));
const WikiWriteView = lazy(() => import('./WikiWriteView').then((m) => ({ default: m.WikiWriteView })));

export function TrainingDetailPane({
  section,
  fromRoutine,
  store,
  selectedExercise,
  selectedNote,
  editingNote,
  prefillLinks,
  hasAi,
  onBackFromExercise,
  onEditExercise,
  onDeleteExercise,
  onSelectExercise,
  onSaveNote,
  onDoneEditingNote,
  onBackFromNote,
  onEditNote,
  onDeleteNote,
  onAskAiWiki,
}: {
  section: TrainingSidebarSection;
  fromRoutine: boolean;
  store: TrainingStore;
  selectedExercise: CalisthenicsExercise | null;
  selectedNote: TrainingWikiNote | null;
  editingNote: TrainingWikiNote | 'new' | null;
  prefillLinks?: TrainingMediaLink[];
  hasAi: boolean;
  onBackFromExercise: () => void;
  onEditExercise: (ex: CalisthenicsExercise) => void;
  onDeleteExercise: (id: string) => void;
  onSelectExercise: (id: string) => void;
  onSaveNote: (note: TrainingWikiNote) => void;
  onDoneEditingNote: (savedId: string | null) => void;
  onBackFromNote: () => void;
  onEditNote: (note: TrainingWikiNote) => void;
  onDeleteNote: (id: string) => void;
  onAskAiWiki: () => void;
}) {
  return (
    <Suspense fallback={<Skeleton kind="training" />}>
      {section === 'exercises' ? (
        selectedExercise ? (
          <ExerciseDetailView
            backLabel={fromRoutine ? 'Rutina' : 'Ejercicios'}
            exercise={selectedExercise}
            allExercises={store.exercises}
            sessions={store.sessions}
            bodyModel={store.settings.bodyModel}
            onBack={onBackFromExercise}
            onEdit={onEditExercise}
            onDelete={onDeleteExercise}
            onQuickAdd={store.saveExercise}
            onSelectExercise={onSelectExercise}
          />
        ) : (
          <p className="py-12 text-center text-sm text-[var(--ink-faint)]">
            Añade tu primer ejercicio para empezar.
          </p>
        )
      ) : editingNote ? (
        <WikiWriteView
          initial={editingNote === 'new' ? null : editingNote}
          initialMediaLinks={editingNote === 'new' ? prefillLinks : undefined}
          onSave={onSaveNote}
          onDone={onDoneEditingNote}
        />
      ) : selectedNote ? (
        <WikiReadView
          note={selectedNote}
          onBack={onBackFromNote}
          onEdit={() => onEditNote(selectedNote)}
          onDelete={onDeleteNote}
          onAskAi={hasAi ? onAskAiWiki : undefined}
        />
      ) : (
        <p className="py-12 text-center text-sm text-[var(--ink-faint)]">
          Crea tu primer apunte para empezar.
        </p>
      )}
    </Suspense>
  );
}
