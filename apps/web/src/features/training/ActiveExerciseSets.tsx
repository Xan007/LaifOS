import NumberFlow from '@number-flow/react';
import { Minus, Play, Plus, Square } from 'lucide-react';
import type { CalisthenicsExercise, SetEffort, TimerPhase, WorkoutSession } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { TactileCheck } from '../../components/ui/TactileCheck';
import { triggerHaptic } from '../../lib/sound-haptics';
import { WorkoutRingClock } from './WorkoutRingClock';

export interface ActiveHoldState {
  phase: 'prep' | 'hold';
  startedAtMs: number;
  durationSec: number;
  remainingMs: number;
  progress: number;
  countdownTick: 3 | 2 | 1 | null;
}

function getPreviousReps(sessions: readonly WorkoutSession[], exerciseId: string, setIdx: number): number | null {
  for (const s of sessions) {
    const entry = s.entries.find((e) => e.exerciseId === exerciseId);
    const prevSet = entry?.sets[setIdx];
    if (prevSet?.completed) return prevSet.repsOrSec;
  }
  return null;
}

export function ActiveExerciseSets({
  exerciseId,
  exercise,
  targetRepsOrSec,
  sets,
  sessions,
  holdState,
  onToggleHold,
  onUpdateSet,
  onToggleSetDone,
  onAddSet,
}: {
  exerciseId: string;
  exercise?: CalisthenicsExercise;
  targetRepsOrSec: number;
  sets: Array<{ repsOrSec: number; completed: boolean; effort?: SetEffort }>;
  sessions: readonly WorkoutSession[];
  holdState: ActiveHoldState | null;
  onToggleHold: () => void;
  onUpdateSet: (idx: number, patch: { repsOrSec?: number }) => void;
  onToggleSetDone: (idx: number) => void;
  onAddSet?: () => void;
}) {
  const isHold = exercise?.mode === 'hold';
  const step = isHold ? 5 : 1;

  const ringPhase: TimerPhase | null = holdState
    ? {
        index: 0,
        kind: holdState.phase === 'prep' ? 'prep' : 'work',
        label: exercise?.name ?? 'Hold',
        durationSec: holdState.durationSec,
        round: 1,
        totalRounds: 1,
        cycle: 1,
        totalCycles: 1,
      }
    : null;

  return (
    <div className="space-y-3">
      {isHold && (
        <div className="flex flex-col items-center gap-3 border-b border-[var(--line)] pb-4">
          {holdState && ringPhase && (
            <WorkoutRingClock
              phase={ringPhase}
              displayMs={holdState.remainingMs}
              progress={holdState.progress}
              countdownTick={holdState.countdownTick}
              compact
            />
          )}
          <Button
            type="button"
            variant={holdState ? 'quiet' : 'primary'}
            onClick={onToggleHold}
            className="inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-5 text-xs font-medium"
          >
            {holdState ? <Square size={12} /> : <Play size={13} />}
            {holdState ? 'Detener' : `${targetRepsOrSec} s (prep 5 s)`}
          </Button>
        </div>
      )}

      <ul className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
        {sets.map((set, idx) => {
          const prev = getPreviousReps(sessions, exerciseId, idx);
          return (
            <li
              key={idx}
              className={`flex items-center justify-between gap-2 px-1 py-3 transition-colors duration-200 ${
                set.completed ? 'rounded-xl bg-[color-mix(in_oklch,var(--accent)_9%,transparent)] px-2.5' : ''
              }`}
            >
              <div className="flex min-w-0 items-baseline gap-2.5">
                <span className="w-5 text-sm font-semibold tabular-nums text-[var(--ink-soft)]">
                  {idx + 1}
                </span>
                {prev !== null && (
                  <span className="truncate text-xs tabular-nums text-[var(--ink-faint)]">
                    ant. {prev}
                    {isHold ? ' s' : ''}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Menos"
                  onClick={() => {
                    triggerHaptic('selection');
                    onUpdateSet(idx, { repsOrSec: Math.max(0, set.repsOrSec - step) });
                  }}
                  className="tr-press grid size-9 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                >
                  <Minus size={14} />
                </button>
                <span className="min-w-12 text-center text-base font-semibold tabular-nums text-[var(--ink)]">
                  <NumberFlow value={set.repsOrSec} suffix={isHold ? ' s' : ''} />
                </span>
                <button
                  type="button"
                  aria-label="Más"
                  onClick={() => {
                    triggerHaptic('selection');
                    onUpdateSet(idx, { repsOrSec: set.repsOrSec + step });
                  }}
                  className="tr-press grid size-9 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]"
                >
                  <Plus size={14} />
                </button>
                <button
                  type="button"
                  aria-pressed={set.completed}
                  aria-label={set.completed ? 'Serie completada' : 'Marcar serie'}
                  onClick={() => onToggleSetDone(idx)}
                  className={`tr-press ml-1.5 grid size-10 cursor-pointer place-items-center rounded-full border transition-colors ${
                    set.completed
                      ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                      : 'border-[var(--line)] bg-[var(--bg-inset)] text-transparent hover:border-[var(--ink-faint)]'
                  }`}
                >
                  <TactileCheck checked={set.completed} size={18} />
                </button>
              </div>
            </li>
          );
        })}
      </ul>

      {onAddSet && (
        <button
          type="button"
          onClick={() => {
            triggerHaptic('selection');
            onAddSet();
          }}
          className="tr-press flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-inset)] text-xs font-medium text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
        >
          <Plus size={14} /> Añadir serie
        </button>
      )}
    </div>
  );
}
