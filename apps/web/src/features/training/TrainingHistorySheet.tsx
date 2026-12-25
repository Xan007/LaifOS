import type { WorkoutSession } from '@laifos/core';
import { TrainingSheet } from './TrainingSheet';

export function TrainingHistorySheet({
  sessions,
  onClose,
}: {
  sessions: readonly WorkoutSession[];
  onClose: () => void;
}) {
  return (
    <TrainingSheet title="Historial" close={onClose} size="md">
      {sessions.length === 0 ? (
        <p className="py-6 text-center text-sm text-[var(--ink-faint)]">
          Todavía no hay sesiones guardadas.
        </p>
      ) : (
        <ul className="divide-y divide-[var(--line)]">
          {sessions.slice(0, 20).map((s) => {
            const sets = s.entries.reduce(
              (acc, e) => acc + e.sets.filter((st) => st.completed).length,
              0,
            );
            return (
              <li key={s.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <span className="truncate font-medium text-[var(--ink)]">{s.templateName}</span>
                <span className="shrink-0 text-xs text-[var(--ink-faint)]">
                  {sets} {sets === 1 ? 'serie' : 'series'},{' '}
                  {new Date(s.finishedAt).toLocaleDateString('es', { day: 'numeric', month: 'short' })}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </TrainingSheet>
  );
}
