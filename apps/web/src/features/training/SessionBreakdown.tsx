import type { CalisthenicsExercise, WorkoutSession } from '@laifos/core';

export function SessionBreakdown({ session, exercises }: {
  session: WorkoutSession;
  exercises?: readonly CalisthenicsExercise[];
}) {
  return (
    <ul className="divide-y divide-[var(--line)] text-sm">
      {session.entries.map((entry, index) => {
        const exercise = exercises?.find(ex => ex.id === entry.exerciseId);
        const sets = entry.sets.filter(set => set.completed).map(set => set.repsOrSec);
        if (!sets.length) return null;
        const values = sets.length > 1 && new Set(sets).size === 1
          ? `${sets.length} × ${sets[0]}` : sets.join(', ');
        return (
          <li key={index} className="flex items-baseline justify-between gap-3 py-2">
            <span className="min-w-0 break-words">{entry.exerciseName ?? exercise?.name}</span>
            <span className="text-right tabular-nums">{values} {exercise ? exercise.mode === 'hold' ? 's' : 'reps' : ''}</span>
          </li>
        );
      })}
    </ul>
  );
}
