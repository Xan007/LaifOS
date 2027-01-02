import { useMemo, useState } from 'react';
import { ArrowLeft, MoreHorizontal, Plus } from 'lucide-react';
import { MUSCLE_LABELS_ES, type CalisthenicsExercise, type WorkoutSession } from '@laifos/core';
import { Button, IconButton } from '../../components/ui/Controls';
import { Popover } from '../../components/ui/Popover';
import { triggerHaptic } from '../../lib/sound-haptics';
import {
  findProgressionPathForId,
  forLibrary,
  fullKnowledgeCatalog,
  resolveKnowledgeExerciseId,
} from './discoveryCatalog';
import { ExerciseProgressChart } from './ExerciseProgressChart';
import { ExerciseTechniqueDisclosure } from './ExerciseTechniqueDisclosure';
import { ExerciseMotionDemo, getExerciseMotion } from './motion';
import { MusclePickerMap } from './MusclePickerMap';
import { TrainingConfirmDeleteSheet } from './TrainingConfirmDeleteSheet';
import { VideoReferenceCard } from './VideoReferenceCard';

interface ProgressionChainItem {
  id: string;
  name: string;
  isCurrent: boolean;
  saved?: CalisthenicsExercise;
  catalogEntry?: CalisthenicsExercise;
}

function buildProgressionChain(
  current: CalisthenicsExercise,
  allExercises: readonly CalisthenicsExercise[],
): ProgressionChainItem[] {
  const byId = new Map(allExercises.map((e) => [e.id, e]));
  const seen = new Set<string>([current.id]);
  const easier: CalisthenicsExercise[] = [];
  let cursor = current.easierId ? byId.get(current.easierId) : undefined;
  while (cursor && !seen.has(cursor.id) && easier.length < 4) {
    seen.add(cursor.id);
    easier.unshift(cursor);
    cursor = cursor.easierId ? byId.get(cursor.easierId) : undefined;
  }
  const harder: CalisthenicsExercise[] = [];
  cursor = current.harderId ? byId.get(current.harderId) : undefined;
  while (cursor && !seen.has(cursor.id) && harder.length < 4) {
    seen.add(cursor.id);
    harder.push(cursor);
    cursor = cursor.harderId ? byId.get(cursor.harderId) : undefined;
  }
  if (easier.length > 0 || harder.length > 0) {
    return [...easier, current, ...harder].map((step) => ({
      id: step.id,
      name: step.name,
      isCurrent: step.id === current.id,
      saved: step,
    }));
  }

  const knowledgeId = resolveKnowledgeExerciseId(current);
  const path = knowledgeId ? findProgressionPathForId(knowledgeId) : undefined;
  if (!knowledgeId || !path) return [];

  const catalogById = new Map(fullKnowledgeCatalog().map((e) => [e.id, e]));
  const savedByKnowledge = new Map<string, CalisthenicsExercise>();
  for (const ex of allExercises) {
    const kId = resolveKnowledgeExerciseId(ex);
    if (kId && !savedByKnowledge.has(kId)) savedByKnowledge.set(kId, ex);
  }
  const idx = path.exerciseIds.indexOf(knowledgeId);
  const slice = path.exerciseIds.slice(Math.max(0, idx - 2), Math.min(path.exerciseIds.length, idx + 3));
  return slice.flatMap((id): ProgressionChainItem[] => {
    const catalogEntry = catalogById.get(id);
    if (!catalogEntry) return [];
    const isCurrent = id === knowledgeId;
    const saved = isCurrent ? current : (byId.get(id) ?? savedByKnowledge.get(id));
    return [{
      id: saved?.id ?? id,
      name: saved?.name ?? catalogEntry.name,
      isCurrent,
      saved,
      catalogEntry,
    }];
  });
}

export function ExerciseDetailView({
  exercise,
  allExercises,
  sessions = [],
  bodyModel = 'male',
  backLabel = 'Ejercicios',
  onBack,
  onEdit,
  onDelete,
  onQuickAdd,
  onSelectExercise,
}: {
  exercise: CalisthenicsExercise;
  allExercises: readonly CalisthenicsExercise[];
  sessions?: readonly WorkoutSession[];
  bodyModel?: 'male' | 'female';
  backLabel?: string;
  onBack?: () => void;
  onEdit: (ex: CalisthenicsExercise) => void;
  onDelete?: (id: string) => void;
  onQuickAdd?: (ex: CalisthenicsExercise) => void;
  onSelectExercise: (id: string) => void;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
  const [visualMode, setVisualMode] = useState<'motion' | 'muscles'>('motion');

  const chain = useMemo(() => buildProgressionChain(exercise, allExercises), [exercise, allExercises]);
  const motionSpec = useMemo(() => getExerciseMotion(exercise), [exercise]);
  const hasMuscles = exercise.primaryMuscles.length > 0 || exercise.secondaryMuscles.length > 0;
  const cueTrim = exercise.cue?.trim() ?? '';
  const notesTrim = exercise.notes?.trim() ?? '';
  const showSeparateCue = Boolean(cueTrim && (!notesTrim || !notesTrim.startsWith(cueTrim)));

  return (
    <>
      <article className="tr-reader mx-auto w-full max-w-2xl space-y-6 pb-10">
        {onBack && (
          <Button
            type="button"
            variant="quiet"
            onClick={onBack}
            className="inline-flex !min-h-9 !min-w-0 items-center gap-1.5 whitespace-nowrap px-2.5 py-1.5 text-[13px] text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>{backLabel}</span>
          </Button>
        )}

        <header className="flex items-start justify-between gap-4 border-b border-[var(--line)] pb-4">
          <div className="min-w-0 space-y-1">
            <h2 className="break-words text-2xl font-semibold tracking-[-0.025em] text-[var(--ink)]">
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

        {(motionSpec || hasMuscles) && (
          <section className="space-y-2.5">
            {motionSpec && hasMuscles && (
              <div className="flex items-center justify-end gap-3">
                {(['motion', 'muscles'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={visualMode === mode}
                    onClick={() => setVisualMode(mode)}
                    className={`!min-h-7 !min-w-0 cursor-pointer px-1 text-xs font-medium transition-colors ${
                      visualMode === mode
                        ? 'text-[var(--ink)] underline underline-offset-4'
                        : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'
                    }`}
                  >
                    {mode === 'motion' ? 'Movimiento' : 'Músculos'}
                  </button>
                ))}
              </div>
            )}

            {motionSpec && (!hasMuscles || visualMode === 'motion') ? (
              <div className="space-y-2.5">
                <ExerciseMotionDemo spec={motionSpec} exerciseName={exercise.name} />
                {hasMuscles && (
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--ink-soft)]">
                    {exercise.primaryMuscles.length > 0 && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-[var(--tr-muscle-primary)]" aria-hidden="true" />
                        {exercise.primaryMuscles.map((m) => MUSCLE_LABELS_ES[m]).join(', ')}
                      </span>
                    )}
                    {exercise.secondaryMuscles.length > 0 && (
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2 rounded-full bg-[var(--tr-muscle-secondary)]" aria-hidden="true" />
                        {exercise.secondaryMuscles.map((m) => MUSCLE_LABELS_ES[m]).join(', ')}
                      </span>
                    )}
                  </div>
                )}
              </div>
            ) : hasMuscles ? (
              <MusclePickerMap
                primaryMuscles={exercise.primaryMuscles}
                secondaryMuscles={exercise.secondaryMuscles}
                bodyModel={bodyModel}
                readOnly
                compact
              />
            ) : null}
          </section>
        )}

        {(showSeparateCue || notesTrim) && (
          <div className="space-y-2 text-[15px] leading-[1.68] text-[var(--ink-soft)]">
            {showSeparateCue && <p className="text-[var(--ink)]">{cueTrim}</p>}
            {notesTrim && <p className="whitespace-pre-line">{notesTrim}</p>}
          </div>
        )}

        <ExerciseTechniqueDisclosure exercise={exercise} />

        <ExerciseProgressChart exerciseId={exercise.id} mode={exercise.mode} sessions={sessions} />

        {exercise.mediaLinks.length > 0 && (
          <details key={'media-' + exercise.id} className="space-y-3 border-t border-[var(--line)]">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Vídeos</summary>
            {exercise.mediaLinks.map((link) => (
              <VideoReferenceCard key={link.id} link={link} />
            ))}
          </details>
        )}

        {chain.length > 1 && (
          <details key={exercise.id} className="border-t border-[var(--line)]">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium">Progresión</summary>
            <ol className="relative space-y-0.5">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-3.5 bottom-3.5 left-[9px] w-[1.5px] bg-[var(--line)]"
              />
              {chain.map((step) => (
                <li key={step.id} className="relative flex items-center gap-2">
                  {step.isCurrent ? (
                    <div
                      aria-current="step"
                      className="flex min-h-9 flex-1 items-center gap-3 px-1 py-1 text-sm font-medium text-[var(--ink)]"
                    >
                      <span
                        aria-hidden="true"
                        className="relative z-10 size-3 shrink-0 rounded-full bg-[var(--accent)] ring-4 ring-[var(--bg-canvas)]"
                      />
                      <span>{step.name}</span>
                    </div>
                  ) : step.saved ? (
                    <button
                      type="button"
                      onClick={() => onSelectExercise(step.saved!.id)}
                      className="group flex !min-h-9 !min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg px-1 py-1 text-left text-sm text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
                    >
                      <span
                        aria-hidden="true"
                        className="relative z-10 size-3 shrink-0 rounded-full border border-[var(--accent)] bg-[var(--bg-canvas)]"
                      />
                      <span>{step.name}</span>
                    </button>
                  ) : (
                    <>
                      <div className="flex min-h-9 flex-1 items-center gap-3 px-1 py-1 text-sm text-[var(--ink-faint)]">
                        <span
                          aria-hidden="true"
                          className="relative z-10 size-3 shrink-0 rounded-full border border-[var(--line)] bg-[var(--bg-canvas)]"
                        />
                        <span>{step.name}</span>
                      </div>
                      {onQuickAdd && step.catalogEntry && (
                        <button
                          type="button"
                          aria-label={`Añadir ${step.name}`}
                          title={`Añadir ${step.name} a mis ejercicios`}
                          onClick={() => {
                            triggerHaptic('selection');
                            onQuickAdd(forLibrary(step.catalogEntry!, allExercises));
                          }}
                          className="tr-press grid !size-7 !min-h-7 !min-w-7 shrink-0 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                        >
                          <Plus size={13} />
                        </button>
                      )}
                    </>
                  )}
                </li>
              ))}
            </ol>
          </details>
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
