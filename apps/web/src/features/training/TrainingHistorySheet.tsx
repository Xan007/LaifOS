import { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import type { CalisthenicsExercise, WorkoutSession } from '@laifos/core';
import { TrainingConfirmDeleteSheet } from './TrainingConfirmDeleteSheet';
import { TrainingHistorySessionRow } from './TrainingHistorySessionRow';
import { TrainingSheet } from './TrainingSheet';

const PAGE_SIZE = 20;

export function TrainingHistorySheet({
  sessions,
  exercises = [],
  linkedHabitLabel,
  onUpdateSession,
  onDeleteSession,
  onOpenQuickSession,
  onClose,
}: {
  sessions: readonly WorkoutSession[];
  exercises?: readonly CalisthenicsExercise[];
  linkedHabitLabel?: string;
  onUpdateSession?: (session: WorkoutSession) => void;
  onDeleteSession?: (id: string) => void;
  onOpenQuickSession?: () => void;
  onClose: () => void;
}) {
  const [pendingDelete, setPendingDelete] = useState<WorkoutSession | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const sortedSessions = useMemo(
    () =>
      [...sessions]
        .filter((s) => !s.deletedAt)
        .sort((a, b) => Date.parse(b.finishedAt) - Date.parse(a.finishedAt)),
    [sessions],
  );

  const exercisesById = useMemo(
    () => new Map(exercises.map((e) => [e.id, e])),
    [exercises],
  );

  const visibleSessions = sortedSessions.slice(0, visibleCount);
  const remaining = sortedSessions.length - visibleSessions.length;

  return (
    <>
      <TrainingSheet
        title="Historial"
        close={onClose}
        size="md"
        headerAction={
          onOpenQuickSession ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenQuickSession();
              }}
              className="tr-press inline-flex !min-h-9 !min-w-0 shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink)] transition-colors hover:text-[var(--accent)]"
            >
              <Plus size={13} /> Registrar
            </button>
          ) : undefined
        }
      >
        {sortedSessions.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--ink-faint)]">
            Todavía no hay sesiones guardadas.
          </p>
        ) : (
          <div className="space-y-3">
            <ul className="divide-y divide-[var(--line)]">
              {visibleSessions.map((s) => (
                <TrainingHistorySessionRow
                  key={s.id}
                  session={s}
                  exercisesById={exercisesById}
                  linkedHabitLabel={linkedHabitLabel}
                  onUpdateSession={onUpdateSession}
                  onRequestDelete={onDeleteSession ? setPendingDelete : undefined}
                />
              ))}
            </ul>

            {remaining > 0 && (
              <div className="border-t border-[var(--line)] pt-2 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 25)}
                  className="inline-flex !min-h-10 cursor-pointer items-center justify-center rounded-full bg-[var(--bg-inset)] px-4 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
                >
                  Ver más ({remaining} restantes)
                </button>
              </div>
            )}
          </div>
        )}
      </TrainingSheet>

      <TrainingConfirmDeleteSheet
        spec={
          pendingDelete && onDeleteSession
            ? {
                title: '¿Borrar esta sesión?',
                description: `Se eliminará "${pendingDelete.templateName}" del historial.`,
                confirmLabel: 'Borrar sesión',
                onConfirm: () => onDeleteSession(pendingDelete.id),
              }
            : null
        }
        onClose={() => setPendingDelete(null)}
      />
    </>
  );
}
