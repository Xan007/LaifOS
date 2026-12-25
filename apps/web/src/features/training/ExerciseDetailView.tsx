import { useState } from 'react';
import { ArrowLeft, MoreHorizontal } from 'lucide-react';
import type { CalisthenicsExercise, WorkoutSession } from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { Popover } from '../../components/ui/Popover';
import { ExerciseProgressChart } from './ExerciseProgressChart';
import { MusclePickerMap } from './MusclePickerMap';
import { TrainingConfirmDeleteSheet } from './TrainingConfirmDeleteSheet';
import { VideoReferenceCard } from './VideoReferenceCard';

export function ExerciseDetailView({
  exercise,
  allExercises,
  sessions = [],
  bodyModel = 'male',
  onBack,
  onEdit,
  onDelete,
  onSelectExercise,
}: {
  exercise: CalisthenicsExercise;
  allExercises: readonly CalisthenicsExercise[];
  sessions?: readonly WorkoutSession[];
  bodyModel?: 'male' | 'female';
  onBack?: () => void;
  onEdit: (ex: CalisthenicsExercise) => void;
  onDelete?: (id: string) => void;
  onSelectExercise: (id: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const easier = exercise.easierId ? allExercises.find((e) => e.id === exercise.easierId) : undefined;
  const harder = exercise.harderId ? allExercises.find((e) => e.id === exercise.harderId) : undefined;
  const cueTrim = exercise.cue?.trim() ?? '';
  const notesTrim = exercise.notes?.trim() ?? '';
  const showSeparateCue = Boolean(cueTrim && (!notesTrim || !notesTrim.startsWith(cueTrim)));

  return (
    <>
      <article className="mx-auto w-full max-w-[640px] space-y-6 pb-10">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-1 text-sm font-medium text-[var(--ink-soft)] hover:text-[var(--ink)] md:hidden"
          >
            <ArrowLeft size={16} />
            <span>Ejercicios</span>
          </button>
        )}

        <header className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-4">
          <div className="min-w-0 space-y-1">
            <h2 className="text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]">
              {exercise.name}
            </h2>
            <p className="text-xs text-[var(--ink-faint)]">
              {exercise.mode === 'hold' ? 'Por tiempo' : 'Repeticiones'}
            </p>
          </div>
          <div className="relative flex shrink-0 items-center gap-1">
            <Button
              type="button"
              variant="quiet"
              onClick={() => onEdit(exercise)}
              className="shrink-0 whitespace-nowrap"
            >
              Editar
            </Button>
            {onDelete && (
              <>
                <IconButton
                  type="button"
                  aria-label="Más opciones del ejercicio"
                  aria-expanded={menuOpen}
                  onClick={() => setMenuOpen((o) => !o)}
                  className="grid size-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                >
                  <MoreHorizontal size={16} />
                </IconButton>
                <Popover open={menuOpen} onClose={() => setMenuOpen(false)} label="Opciones del ejercicio">
                  <div className="flex min-w-44 flex-col gap-0.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setMenuOpen(false);
                        setConfirmDeleteOpen(true);
                      }}
                      className="cursor-pointer rounded-xl px-3 py-2 text-left font-medium text-[var(--tr-muscle-pain)] hover:bg-[var(--bg-inset)]"
                    >
                      Borrar ejercicio
                    </button>
                  </div>
                </Popover>
              </>
            )}
          </div>
        </header>

        {(showSeparateCue || notesTrim) && (
          <div className="space-y-2 text-[15px] leading-[1.68] text-[var(--ink-soft)]">
            {showSeparateCue && <p className="text-[var(--ink)]">{cueTrim}</p>}
            {notesTrim && <p className="whitespace-pre-line">{notesTrim}</p>}
          </div>
        )}

        <ExerciseProgressChart exerciseId={exercise.id} mode={exercise.mode} sessions={sessions} />

        {exercise.mediaLinks.length > 0 && (
          <div className="space-y-3 border-t border-[var(--line)] pt-5">
            {exercise.mediaLinks.map((link) => (
              <VideoReferenceCard key={link.id} link={link} />
            ))}
          </div>
        )}

        {(exercise.primaryMuscles.length > 0 || exercise.secondaryMuscles.length > 0) && (
          <div className="border-t border-[var(--line)] pt-5">
            <MusclePickerMap
              primaryMuscles={exercise.primaryMuscles}
              secondaryMuscles={exercise.secondaryMuscles}
              bodyModel={bodyModel}
              readOnly
              compact
            />
          </div>
        )}

        {(easier || harder) && (
          <div className="flex flex-wrap gap-2 border-t border-[var(--line)] pt-4">
            {easier && (
              <Button
                type="button"
                variant="quiet"
                onClick={() => onSelectExercise(easier.id)}
                className="bg-[var(--bg-inset)]"
              >
                Más fácil: {easier.name}
              </Button>
            )}
            {harder && (
              <Button
                type="button"
                variant="quiet"
                onClick={() => onSelectExercise(harder.id)}
                className="bg-[var(--bg-inset)]"
              >
                Más difícil: {harder.name}
              </Button>
            )}
          </div>
        )}
      </article>

      <TrainingConfirmDeleteSheet
        spec={
          confirmDeleteOpen && onDelete
            ? {
                title: '¿Borrar este ejercicio?',
                description: `Se quitará "${exercise.name}" de tus ejercicios y de las rutinas donde aparezca.`,
                confirmLabel: 'Borrar ejercicio',
                onConfirm: () => {
                  onDelete(exercise.id);
                  onBack?.();
                },
              }
            : null
        }
        onClose={() => setConfirmDeleteOpen(false)}
      />
    </>
  );
}
