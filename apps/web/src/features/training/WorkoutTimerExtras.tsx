import NumberFlow from '@number-flow/react';
import { Flag } from 'lucide-react';
import type { TimerPresetConfig, TimerSnapshot } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { formatTimerClock } from './WorkoutRingClock';

export function WorkoutTimerExtras({
  mode,
  snap,
  onAddAmrapRound,
  onRecordLap,
}: {
  mode: TimerPresetConfig['mode'];
  snap: TimerSnapshot;
  onAddAmrapRound: () => void;
  onRecordLap: () => void;
}) {
  if (mode === 'amrap') {
    return (
      <div className="flex flex-col items-center gap-2 pt-2">
        <span className="text-3xl font-semibold tabular-nums text-[var(--ink)]">
          <NumberFlow value={snap.amrapRounds} />
        </span>
        <Button
          type="button"
          variant="primary"
          onClick={onAddAmrapRound}
          className="min-h-12 rounded-full px-7 text-sm font-medium"
        >
          +1 ronda
        </Button>
      </div>
    );
  }

  if (mode === 'stopwatch') {
    return (
      <div className="flex w-full max-w-xs flex-col items-center gap-3">
        <Button
          type="button"
          variant="quiet"
          onClick={onRecordLap}
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-5 text-sm text-[var(--ink)]"
        >
          <Flag size={14} /> Parcial
        </Button>
        {snap.lapsMs.length > 0 && (
          <ul className="max-h-36 w-full divide-y divide-[var(--line)] overflow-y-auto text-xs">
            {snap.lapsMs.map((lap, i) => (
              <li key={i} className="flex justify-between py-1.5 text-[var(--ink-soft)]">
                <span>Parcial {i + 1}</span>
                <span className="tabular-nums text-[var(--ink)]">{formatTimerClock(lap, true)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  }

  return null;
}
