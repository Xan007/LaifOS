import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { WorkoutSession } from '@laifos/core';
import { TrainingConfirmDeleteSheet } from './TrainingConfirmDeleteSheet';
import { TrainingSheet } from './TrainingSheet';

export function TrainingHistorySheet({
  sessions,
  onDeleteSession,
  onClose,
}: {
  sessions: readonly WorkoutSession[];
  onDeleteSession?: (id: string) => void;
  onClose: () => void;
}) {
  const [pendingDelete, setPendingDelete] = useState<WorkoutSession | null>(null);

  return (
    <>
      <TrainingSheet title="Historial" close={onClose} size="md">
        {sessions.length === 0 ? (
          <p className="py-6 text-center text-sm text-[var(--ink-faint)]">
            Todavía no hay sesiones guardadas.
          </p>
        ) : (
          <ul className="divide-y divide-[var(--line)]">
            {sessions.slice(0, 25).map((s) => {
              const sets = s.entries.reduce(
                (acc, e) => acc + e.sets.filter((st) => st.completed).length,
                0,
              );
              const dateText = new Date(s.finishedAt).toLocaleDateString('es', {
                day: 'numeric',
                month: 'short',
              });
              return (
                <li key={s.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-[var(--ink)]">{s.templateName}</p>
                    <p className="text-xs tabular-nums text-[var(--ink-faint)]">
                      {s.kind === 'mobility'
                        ? `Movilidad, ${dateText}`
                        : `${sets} ${sets === 1 ? 'serie' : 'series'}, ${dateText}`}
                    </p>
                  </div>
                  {onDeleteSession && (
                    <button
                      type="button"
                      aria-label={`Borrar sesión ${s.templateName}`}
                      onClick={() => setPendingDelete(s)}
                      className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-full text-[var(--ink-faint)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--tr-muscle-pain)]"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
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
