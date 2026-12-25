import NumberFlow from '@number-flow/react';
import { motion, useReducedMotion } from 'motion/react';
import { Check } from 'lucide-react';
import type { WorkoutRoundSummary } from '@laifos/core';
import { SPRING_TACTILE } from '../../lib/motion';
import { triggerHaptic } from '../../lib/sound-haptics';

export function WorkoutProgressStrip({
  roundState,
  exerciseNames,
  focusIdx,
  doneInCurrentRound,
  onAdjustCount,
  onSelectExercise,
}: {
  roundState: WorkoutRoundSummary;
  exerciseNames: readonly string[];
  focusIdx: number;
  doneInCurrentRound: readonly boolean[];
  onAdjustCount: (delta: 1 | -1) => void;
  onSelectExercise?: (idx: number) => void;
}) {
  const reduced = useReducedMotion();
  const isCircuit = roundState.mode === 'circuit';

  return (
    <div className="space-y-2.5 border-b border-[var(--line)] pb-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-1.5 text-base font-semibold tracking-tight text-[var(--ink)]">
          <span>{isCircuit ? 'Vuelta' : 'Serie'}</span>
          <span className="tabular-nums text-[var(--accent)]">
            <NumberFlow value={roundState.currentNumber} />
          </span>
          <span className="text-sm font-normal tabular-nums text-[var(--ink-soft)]">
            de {roundState.totalCount}
          </span>
        </div>

        <div className="flex items-center gap-1" role="group" aria-label={isCircuit ? 'Ajustar vuelta' : 'Ajustar serie'}>
          <button
            type="button"
            aria-label={isCircuit ? 'Restar vuelta' : 'Restar serie'}
            disabled={roundState.completedCount <= 0}
            onClick={() => {
              triggerHaptic('selection');
              onAdjustCount(-1);
            }}
            className="tr-press inline-flex h-8 min-w-9 cursor-pointer items-center justify-center rounded-full bg-[var(--bg-inset)] px-2 text-xs font-medium tabular-nums text-[var(--ink-soft)] hover:text-[var(--ink)] disabled:opacity-35"
          >
            -1
          </button>
          <button
            type="button"
            aria-label={isCircuit ? 'Sumar vuelta' : 'Sumar serie'}
            onClick={() => {
              triggerHaptic('selection');
              onAdjustCount(1);
            }}
            className="tr-press inline-flex h-8 min-w-9 cursor-pointer items-center justify-center rounded-full bg-[var(--bg-inset)] px-2 text-xs font-medium tabular-nums text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            +1
          </button>
        </div>
      </div>

      {/* Visual dots for rounds / sets */}
      <div
        className="flex flex-wrap items-center gap-2"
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
            animate={
              reduced
                ? undefined
                : { scale: dot === 'current' ? 1.15 : 1 }
            }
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

      {/* Round exercise sequence in Rotando mode */}
      {isCircuit && exerciseNames.length > 1 && (
        <div className="space-y-1 pt-0.5">
          <p className="text-[11px] tabular-nums text-[var(--ink-faint)]">
            Ejercicio {focusIdx + 1} de {exerciseNames.length}
          </p>
          <div className="flex flex-wrap items-center gap-y-1 text-xs">
            {exerciseNames.map((name, idx) => {
              const active = idx === focusIdx;
              const done = Boolean(doneInCurrentRound[idx]);
              return (
                <span key={`${name}-${idx}`} className="inline-flex items-center">
                  {idx > 0 && (
                    <span aria-hidden="true" className="mx-1.5 text-[var(--ink-faint)]">
                      →
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectExercise?.(idx)}
                    className={`inline-flex max-w-[11rem] cursor-pointer items-center gap-1 truncate rounded-full px-1.5 py-0.5 transition-colors ${
                      active
                        ? 'bg-[var(--bg-inset)] font-medium text-[var(--ink)]'
                        : done
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--ink-faint)] hover:text-[var(--ink-soft)]'
                    }`}
                  >
                    {done && <Check size={11} strokeWidth={2.5} className="shrink-0" />}
                    <span className="truncate">{name}</span>
                  </button>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
