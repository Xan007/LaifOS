import { useMemo } from 'react';
import { MotionConfig } from 'motion/react';
import { defaults } from '../../lib/motion';
import { ActiveWorkoutView } from './ActiveWorkoutView';
import {
  scratchpadToMinimalExercises,
  scratchpadToWorkoutTemplate,
  type ActiveWorkoutScratchpad,
} from './activeWorkoutScratchpad';
import './training.css';

/**
 * Isolated workout surface rendered ONLY while the E2EE vault is genuinely locked
 * (encryption keys cleared from memory). Contains zero navigation chrome, zero private
 * vault data, and zero access to Journal, Plans, Shopping, Settings, or past history.
 */
export function LockedWorkoutShell({
  scratchpad,
  onExitToUnlock,
  onFinishedPendingSave,
}: {
  scratchpad: ActiveWorkoutScratchpad;
  onExitToUnlock: () => void;
  onFinishedPendingSave: (draft: ActiveWorkoutScratchpad) => void;
}) {
  const template = useMemo(() => scratchpadToWorkoutTemplate(scratchpad), [scratchpad]);
  const exercises = useMemo(() => scratchpadToMinimalExercises(scratchpad), [scratchpad]);

  return (
    <MotionConfig reducedMotion="user" transition={defaults}>
      <div className="min-h-svh bg-[var(--bg-canvas)] px-4 pt-[calc(0.75rem+env(safe-area-inset-top,0px))] pb-[env(safe-area-inset-bottom,0px)] text-[var(--ink)] sm:px-6">
        <ActiveWorkoutView
          template={template}
          exercises={exercises}
          sessions={[]}
          warmedUp={scratchpad.warmedUp}
          initialScratchpad={scratchpad}
          vaultLocked
          persistScratchpad
          onComplete={() => {
            /* Locked workouts always route through onFinishWhileLocked. */
          }}
          onFinishWhileLocked={onFinishedPendingSave}
          onCancel={onExitToUnlock}
        />
      </div>
    </MotionConfig>
  );
}
