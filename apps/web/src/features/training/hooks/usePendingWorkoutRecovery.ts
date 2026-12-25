import { useEffect, useRef, useState } from 'react';
import {
  trainingSettingsSchema,
  workoutSessionSchema,
  type WorkoutSession,
} from '@laifos/core';
import type { VaultContextValue } from '../../vault/vaultContextTypes';
import {
  clearActiveWorkoutScratchpad,
  readActiveWorkoutScratchpad,
  scratchpadToWorkoutSession,
} from '../activeWorkoutScratchpad';

let pendingSummarySession: WorkoutSession | null = null;

export function consumeRecoveredWorkoutSession(): WorkoutSession | null {
  const session = pendingSummarySession;
  pendingSummarySession = null;
  return session;
}

/**
 * Runs inside VaultAppShell when the vault unlocks:
 * - If a workout finished while locked (`pending_save`), encrypts & saves it into
 *   the E2EE vault, clears the temporary scratchpad, notifies the user calmly, and
 *   opens Entreno on the session summary screen.
 * - If a workout is still active (`active`), routes directly to Entreno to resume it.
 */
export function usePendingWorkoutRecovery({
  unlocked,
  getRepo,
  refreshData,
  onOpenTraining,
}: {
  unlocked: boolean;
  getRepo: VaultContextValue['getRepo'];
  refreshData: (type: string) => Promise<void>;
  onOpenTraining: () => void;
}) {
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    if (!unlocked) {
      handledRef.current = false;
      return;
    }
    if (handledRef.current) return;
    const draft = readActiveWorkoutScratchpad();
    if (!draft) return;

    handledRef.current = true;

    if (draft.status === 'active') {
      onOpenTraining();
      return;
    }

    const session = scratchpadToWorkoutSession(draft);
    const repo = getRepo();
    void (async () => {
      try {
        await repo.put('training_session', workoutSessionSchema, session, {
          updatedAt: session.updatedAt,
        });
        const cfg = await repo.get('training_settings', trainingSettingsSchema, 'training-settings');
        if (cfg && cfg.nextTemplateId && session.templateId === cfg.nextTemplateId) {
          await repo.put(
            'training_settings',
            trainingSettingsSchema,
            { ...cfg, nextTemplateId: null, updatedAt: session.updatedAt },
            { updatedAt: session.updatedAt },
          );
          await refreshData('training_settings');
        }
        clearActiveWorkoutScratchpad();
        pendingSummarySession = session;
        await refreshData('training_session');
        setSavedNotice('Guardamos tu entreno de hoy en la bóveda');
        onOpenTraining();
      } catch {
        // Keep pending_save draft intact so it can retry cleanly on next unlock.
        handledRef.current = false;
      }
    })();
  }, [unlocked, getRepo, refreshData, onOpenTraining]);

  useEffect(() => {
    if (!savedNotice) return;
    const timer = window.setTimeout(() => setSavedNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [savedNotice]);

  return { savedNotice, dismissSavedNotice: () => setSavedNotice(null) };
}
