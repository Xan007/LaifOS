import NumberFlow from '@number-flow/react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, ChevronRight } from 'lucide-react';
import { shortenWorkoutExerciseNames, type WorkoutRoundSummary } from '@laifos/core';
import { SPRING_TACTILE } from '../../lib/motion';

export function WorkoutProgressStrip({
  roundState,
  exerciseNames,
  focusIdx,
  doneInCurrentRound,
  onSelectExercise,
}: {
  roundState: WorkoutRoundSummary;
  exerciseNames: readonly string[];
  focusIdx: number;
  doneInCurrentRound: readonly boolean[];
  onSelectExercise?: (idx: number) => void;
}) {
  const reduced = useReducedMotion();
  const isCircuit = roundState.mode === 'circuit';
  const shortNames = isCircuit ? shortenWorkoutExerciseNames(exerciseNames) : [];

  return (
    <div className="flex flex-col items-center gap-2 text-center">
      <div className="flex items-baseline gap-1.5 text-sm font-medium tracking-tight text-[var(--ink)]">
        <span>{isCircuit ? 'Vuelta' : 'Serie'}</span>
        <span className="tabular-nums font-semibold text-[var(--accent)]">
          <NumberFlow value={roundState.currentNumber} />
        </span>
        <span className="tabular-nums text-[var(--ink-soft)]">de {roundState.totalCount}</span>
      </div>

      <div
        className="flex flex-wrap items-center justify-center gap-2"
        aria-label={
          isCircuit
            ? `${roundState.completedCount} de ${roundState.totalCount} vueltas completadas`
            : `${roundState.completedCount} de ${roundState.totalCount} series completadas`
        }
      >
        {roundState.dots.map((dot, idx) => (
          <motion.span
            key={idx}
            initial={false}
            animate={reduced ? undefined : { scale: dot === 'current' ? 1.15 : 1 }}
            transition={SPRING_TACTILE}
            className={`inline-block size-2.5 rounded-full transition-colors ${
              dot === 'done'
                ? 'bg-[var(--accent)]'
                : dot === 'current'
                  ? 'border-2 border-[var(--accent)] bg-transparent'
                  : 'bg-[var(--bg-inset)] ring-1 ring-inset ring-[var(--line)]'
            }`}
          />
        ))}
      </div>

      {isCircuit && exerciseNames.length > 1 ? (
        <div
          data-no-swipe="true"
          className="no-scrollbar flex max-w-full items-center gap-0.5 overflow-x-auto px-1 pt-0.5 text-sm"
          aria-label="Orden de la vuelta"
        >
          {shortNames.map((shortName, idx) => {
            const active = idx === focusIdx;
            const done = Boolean(doneInCurrentRound[idx]);
            return (
              <span key={`${exerciseNames[idx]}-${idx}`} className="inline-flex shrink-0 items-center">
                {idx > 0 && (
                  <ChevronRight size={12} aria-hidden="true" className="mx-0.5 shrink-0 text-[var(--ink-faint)]" />
                )}
                <button
                  type="button"
                  title={exerciseNames[idx]}
                  onClick={() => onSelectExercise?.(idx)}
                  className={`inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 transition-colors ${
                    active
                      ? 'bg-[var(--bg-inset)] font-medium text-[var(--ink)]'
                      : done
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'
                  }`}
                >
                  {done && <Check size={11} strokeWidth={2.5} className="shrink-0" />}
                  <span>{shortName}</span>
                </button>
              </span>
            );
          })}
        </div>
      ) : exerciseNames.length > 1 ? (
        <p className="text-sm tabular-nums text-[var(--ink-faint)]">
          Ejercicio {focusIdx + 1} de {exerciseNames.length}
        </p>
      ) : null}
    </div>
  );
}
