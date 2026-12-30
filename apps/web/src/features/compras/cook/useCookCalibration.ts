import { useCallback, useMemo, useRef } from 'react';
import {
  buildCalibrationSuggestions,
  type CookTimer,
  type ShoppingGroup,
  type StepTimeDelta,
} from '@laifos/core';

/**
 * Tracks per-step timer extensions during a live cook session and builds
 * calm post-cook calibration proposals when entering the done screen.
 */
export function useCookCalibration(originalGroup: ShoppingGroup) {
  const deltasRef = useRef<Map<string, { plannedSeconds: number; deltaSeconds: number }>>(new Map());

  const recordTimerExtend = useCallback((timer: CookTimer | undefined, deltaSeconds: number) => {
    if (!timer?.stepId || !Number.isFinite(deltaSeconds) || deltaSeconds === 0) return;
    const step = originalGroup.steps?.find((s) => s.id === timer.stepId);
    const baseMs = timer.initialDurationMs ?? timer.totalMs ?? 60_000;
    const plannedFromStep =
      step?.durationSeconds ?? (step?.durationMinutes != null ? step.durationMinutes * 60 : undefined);
    const plannedSeconds = Math.max(5, Math.round(plannedFromStep ?? baseMs / 1000));
    const prev = deltasRef.current.get(timer.stepId);
    deltasRef.current.set(timer.stepId, {
      plannedSeconds: prev?.plannedSeconds ?? plannedSeconds,
      deltaSeconds: (prev?.deltaSeconds ?? 0) + Math.round(deltaSeconds),
    });
  }, [originalGroup.steps]);

  const getStepDeltas = useCallback((): StepTimeDelta[] => {
    const out: StepTimeDelta[] = [];
    for (const [stepId, entry] of deltasRef.current.entries()) {
      if (Math.abs(entry.deltaSeconds) < 30) continue;
      out.push({
        stepId,
        plannedSeconds: entry.plannedSeconds,
        actualSeconds: Math.max(5, entry.plannedSeconds + entry.deltaSeconds),
      });
    }
    return out;
  }, []);

  const resetCalibration = useCallback(() => {
    deltasRef.current.clear();
  }, []);

  const getProposals = useCallback(() => {
    const deltas = getStepDeltas();
    if (!deltas.length) return [];
    return buildCalibrationSuggestions(originalGroup, deltas).proposals;
  }, [originalGroup, getStepDeltas]);

  return useMemo(
    () => ({ recordTimerExtend, getStepDeltas, getProposals, resetCalibration }),
    [recordTimerExtend, getStepDeltas, getProposals, resetCalibration],
  );
}
