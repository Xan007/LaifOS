import { Check } from 'lucide-react';
import {
  formatTimerMs,
  matchStepTrackId,
  remainingTimerMs,
  type CookTimer,
  type CookTrack,
  type RecipeStep,
} from '@laifos/core';
import { CookTrackIcon } from './CookTrackIcon';

export function CookTracksBar({
  tracks,
  steps,
  completedStepIds,
  timers,
  now,
  activeTrack,
  onSelectTrack,
}: {
  tracks: readonly CookTrack[];
  steps: readonly RecipeStep[];
  completedStepIds: readonly string[];
  timers: readonly CookTimer[];
  now: number;
  activeTrack: string | null;
  onSelectTrack: (trackId: string | null) => void;
}) {
  if (tracks.length < 2) return null;
  const doneSet = new Set(completedStepIds);
  return (
    <div className="cook-tracks-bar" role="tablist" aria-label="Hilos de cocina">
      {tracks.map((track) => {
        const trackSteps = steps.filter((s) => matchStepTrackId(s.track, tracks) === track.id);
        const doneCount = trackSteps.filter((s) => doneSet.has(s.id)).length;
        const allDone = trackSteps.length > 0 && doneCount === trackSteps.length;
        const trackTimers = timers
          .filter((t) => {
            if (t.track && matchStepTrackId(t.track, tracks) === track.id) return true;
            if (t.stepId) return trackSteps.some((s) => s.id === t.stepId);
            return false;
          })
          .sort((a, b) => remainingTimerMs(a, now) - remainingTimerMs(b, now));
        const leadTimer = trackTimers[0];
        const remMs = leadTimer ? remainingTimerMs(leadTimer, now) : undefined;
        const timerDone = Boolean(leadTimer && leadTimer.pausedRemainingMs == null && remMs === 0);

        return (
          <button
            key={track.id}
            type="button"
            role="tab"
            aria-selected={activeTrack === track.id}
            className={`cook-track-pill ${activeTrack === track.id ? 'is-active' : ''} ${allDone ? 'is-done' : ''} ${timerDone ? 'is-ringing' : ''}`}
            title={`${track.label}, ${doneCount} de ${trackSteps.length}${remMs != null ? ', ' + formatTimerMs(remMs) : ''}`}
            onClick={() => onSelectTrack(track.id)}
          >

            <span className="cook-track-content">
              <span className="cook-track-icon">
                {allDone ? <Check size={13} strokeWidth={2.6} aria-hidden /> : <CookTrackIcon track={track} size={13} />}
              </span>
              <span>{track.label}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
