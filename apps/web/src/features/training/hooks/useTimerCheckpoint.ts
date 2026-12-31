import { useCallback, useEffect } from 'react';
import { pauseTimer, type TimerState } from '@laifos/core';
import { useOptionalVault } from '../../vault/vaultAccess';
import type { ActiveTimerSession } from '../TrainingFocusSurface';
import { saveDraft } from '../trainingDrafts';

export function useCheckpoints(save: () => void, running: boolean) {
  const register = useOptionalVault()?.registerBeforeLock;
  useEffect(() => {
    save();
    if (!running) return;
    const timer = window.setInterval(save, 2000);
    const unregister = register?.(save);
    document.addEventListener('visibilitychange', save);
    window.addEventListener('pagehide', save);
    return () => {
      unregister?.();
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', save);
      window.removeEventListener('pagehide', save);
    };
  }, [save, running, register]);
}

export function useTimerCheckpoint(state: TimerState, title: string, startedAt: string,
  variant: ActiveTimerSession['variant'], templateId?: string, nextTemplate?: ActiveTimerSession['nextTemplate']) {
  const save = useCallback(() => {
    const { timeline: _timeline, config, ...clock } = pauseTimer(state);
    if (clock.status !== 'paused') return;
    void saveDraft({ title, variant, templateId, nextTemplate, config, startedAt, clock });
  }, [state, title, startedAt, variant, templateId, nextTemplate]);
  useCheckpoints(save, state.status === 'running');
  return save;
}
