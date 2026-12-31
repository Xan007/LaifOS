import { Minus, Pause, Play, Plus, Square } from 'lucide-react';
import type { TimerPhase } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { triggerHaptic } from '../../lib/sound-haptics';
import { WorkoutRingClock } from './WorkoutRingClock';

export interface ActiveHoldState {
  phase: 'prep' | 'hold';
  startedAtMs: number;
  durationSec: number;
  paused?: boolean;
  remainingMs: number;
  progress: number;
  countdownTick: 5 | 4 | 3 | 2 | 1 | null;
}

export function ActiveSetTimer({
  exerciseName,
  isHold,
  autoFlow,
  targetRepsOrSec,
  setDurationSec,
  hasIncompleteSets,
  holdState,
  onToggleHold,
  onTogglePause,
  onAdjustHold,
}: {
  exerciseName: string;
  isHold: boolean;
  autoFlow: boolean;
  targetRepsOrSec: number;
  setDurationSec: number;
  hasIncompleteSets: boolean;
  holdState: ActiveHoldState | null;
  onToggleHold: () => void;
  onTogglePause: () => void;
  onAdjustHold: (delta: number) => void;
}) {
  if (!holdState && (!hasIncompleteSets || (!isHold && !autoFlow))) return null;

  const ringPhase: TimerPhase | null = holdState
    ? {
        index: 0,
        kind: holdState.phase === 'prep' ? 'prep' : 'work',
        label: holdState.phase === 'prep' ? 'Prepárate' : exerciseName,
        durationSec: holdState.durationSec,
        round: 1,
        totalRounds: 1,
        cycle: 1,
        totalCycles: 1,
      }
    : null;

  return (
    <div className="flex flex-col items-center gap-3">
      {holdState && ringPhase ? (
        <>
          <WorkoutRingClock
            phase={ringPhase}
            displayMs={holdState.remainingMs}
            progress={holdState.progress}
            countdownTick={holdState.countdownTick}
            paused={Boolean(holdState.paused)}
            onTapToggle={onTogglePause}
            compact
          />
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <button
              type="button"
              onClick={() => { triggerHaptic('selection'); onAdjustHold(-15); }}
              aria-label="Restar 15 segundos"
              className="tr-press inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-0.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs tabular-nums text-[var(--ink)] hover:bg-[var(--bg-elevated)]"
            >
              <Minus size={12} /> 15s
            </button>
            <button
              type="button"
              onClick={() => { triggerHaptic('selection'); onTogglePause(); }}
              aria-label={holdState.paused ? 'Reanudar serie' : 'Pausar serie'}
              className="tr-press inline-flex min-h-11 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-3.5 text-xs font-medium text-[var(--ink)] hover:bg-[var(--bg-elevated)]"
            >
              {holdState.paused ? <Play size={12} /> : <Pause size={12} />}
              {holdState.paused ? 'Reanudar' : 'Pausar'}
            </button>
            <button
              type="button"
              onClick={() => { triggerHaptic('selection'); onAdjustHold(15); }}
              aria-label="Sumar 15 segundos"
              className="tr-press inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-0.5 rounded-full bg-[var(--bg-inset)] px-2.5 text-xs tabular-nums text-[var(--ink)] hover:bg-[var(--bg-elevated)]"
            >
              <Plus size={12} /> 15s
            </button>
            <button
              type="button"
              onClick={() => { triggerHaptic('selection'); onToggleHold(); }}
              aria-label="Detener temporizador"
              className="tr-press inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full px-2.5 text-xs text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
            >
              <Square size={12} />
            </button>
          </div>
        </>
      ) : (
        <Button
          type="button"
          variant={isHold ? 'primary' : 'quiet'}
          onClick={onToggleHold}
          className="inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-medium"
        >
          <Play size={13} />
          {isHold ? `Iniciar ${targetRepsOrSec} s` : `Iniciar automático (~${setDurationSec} s)`}
        </Button>
      )}
    </div>
  );
}
