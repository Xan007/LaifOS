import { useEffect, useMemo, useState } from 'react';
import { computeMuscleReadiness, pickDailySession } from '@laifos/core';
import type { TrainingStore } from '../types';

export function useTrainingReadiness({ templates, sessions, exercises, feelLogs, settings }: Pick<
  TrainingStore, 'templates' | 'sessions' | 'exercises' | 'feelLogs' | 'settings'
>) {
  const [clock, setClock] = useState(0);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) setClock(tick => tick + 1);
    };
    const id = window.setInterval(refresh, 15 * 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  const muscleMap = useMemo(
    () => computeMuscleReadiness(sessions, exercises, feelLogs),
    [sessions, exercises, feelLogs, clock],
  );
  const nextSession = useMemo(
    () => pickDailySession(templates, sessions, exercises, muscleMap, settings),
    [templates, sessions, exercises, muscleMap, settings],
  );
  return { muscleMap, nextSession };
}
