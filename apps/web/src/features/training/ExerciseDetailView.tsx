import { ArrowLeft } from 'lucide-react';
import type { CalisthenicsExercise, WorkoutSession } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { ExerciseProgressChart } from './ExerciseProgressChart';
import { MusclePickerMap } from './MusclePickerMap';
import { VideoReferenceCard } from './VideoReferenceCard';

export function ExerciseDetailView({
  exercise,
  allExercises,
  sessions = [],
  bodyModel = 'male',
  onBack,
  onEdit,
  onSelectExercise,
}: {
  exercise: CalisthenicsExercise;
  allExercises: readonly CalisthenicsExercise[];
  sessions?: readonly WorkoutSession[];
  bodyModel?: 'male' | 'female';
  onBack?: () => void;
  onEdit: (ex: CalisthenicsExercise) => void;
  onSelectExercise: (id: string) => void;
}) {
  const easier = exercise.easierId ? allExercises.find((e) => e.id === exercise.easierId) : undefined;
  const harder = exercise.harderId ? allExercises.find((e) => e.id === exercise.harderId) : undefined;
  const cueTrim = exercise.cue?.trim() ?? '';
  const notesTrim = exercise.notes?.trim() ?? '';
  const showSeparateCue = Boolean(cueTrim && (!notesTrim || !notesTrim.startsWith(cueTrim)));

  return (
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
        <Button
          type="button"
          variant="quiet"
          onClick={() => onEdit(exercise)}
          className="shrink-0 whitespace-nowrap"
        >
          Editar
        </Button>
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
  );
}
