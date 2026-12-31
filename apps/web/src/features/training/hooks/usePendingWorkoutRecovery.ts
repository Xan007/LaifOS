import { removeDraft, savedDrafts } from '../trainingDrafts';
import { useOptionalVault } from '../../vault/vaultAccess';
import { closeLiveWorkout } from './useWorkoutLive';
import { useEffect, useRef, useState } from 'react';
import {
  LIVE_EDITS_ID, LIVE_WORKOUT_ID, liveWorkoutSchema, pendingLiveEdit, mergeLiveFrame,
  trainingSettingsSchema,
  workoutSessionSchema,
  type WorkoutSession,
} from '@laifos/core';
import type { VaultContextValue } from '../../vault/vaultContextTypes';
import {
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
  const vault = useOptionalVault();
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    if (!unlocked) {
      handledRef.current = false;
      return;
    }
    if (handledRef.current) return;
    const draft = readActiveWorkoutScratchpad();
    if (!draft || (draft.vaultBound && !savedDrafts().some(item => item.startedAt === draft.startedAt))) return;

    handledRef.current = true;

    if (draft.status === 'active') {
      onOpenTraining();
      return;
    }


    const repo = getRepo();
    void (async () => {
      try {
        if (vault && vault.sync.provider !== 'local') {
          const { sync } = vault;
          if (navigator.onLine && await sync.checkRemoteSyncStatus().catch(() => false)) {
            await (sync.syncQuiet ?? sync.syncNow)().catch(() => undefined);
          }
          const state = await repo.get('training_live', liveWorkoutSchema, LIVE_WORKOUT_ID).catch(() => null);
          const edit = await repo.get('training_live', liveWorkoutSchema, LIVE_EDITS_ID).catch(() => null);
          const pending = state?.startedAt === draft.startedAt && state.frame && pendingLiveEdit(state, edit);
          if (pending && edit && draft.finishedAt && edit.updatedAt <= draft.finishedAt) {
            const merged = mergeLiveFrame(
              { focus: draft.focusIdx, executionStyle: draft.executionStyle, items: draft.items },
              pending.base,
              pending.frame,
            );
            if (merged.executionStyle) draft.executionStyle = merged.executionStyle;
            draft.items = draft.items.map((item, i) => {
              const next = merged.items[i];
              return next ? { ...item, ...(next.effort ? { effort: next.effort } : {}), sets: next.sets } : item;
            });
          }
        }
        const session = scratchpadToWorkoutSession(draft);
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
        if (vault && vault.sync.provider !== 'local') {
          void closeLiveWorkout(vault, draft.startedAt).catch(() => undefined);
        }
        removeDraft(draft.startedAt);
        pendingSummarySession = session;
        await refreshData('training_session');
        setSavedNotice('Guardamos tu entreno de hoy en la bóveda');
        onOpenTraining();
      } catch {
        // Keep pending_save draft intact so it can retry cleanly on next unlock.
        handledRef.current = false;
      }
    })();
  }, [unlocked, getRepo, refreshData, onOpenTraining, vault]);

  useEffect(() => {
    if (!savedNotice) return;
    const timer = window.setTimeout(() => setSavedNotice(null), 4500);
    return () => window.clearTimeout(timer);
  }, [savedNotice]);

  return { savedNotice, dismissSavedNotice: () => setSavedNotice(null) };
}
