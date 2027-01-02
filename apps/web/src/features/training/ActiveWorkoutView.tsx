import { useWorkoutLive } from './hooks/useWorkoutLive';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  computeExerciseHistory,
  estimateSetDurationSec,
  getSupersetGroups,
  resolvePrimaryWorkoutActionLabel,
  type CalisthenicsExercise,
  type WorkoutKind,
  type WorkoutSession,
  type WorkoutTemplate,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { useBackHandler } from '../../lib/navigation-history';
import { beats } from '../../lib/motion';
import { nextPendingExercise } from './trainingSessionHelpers';
import { ActiveExerciseHeading } from './ActiveExerciseHeading';
import { ActiveExercisePickerSheet } from './ActiveExercisePickerSheet';
import { ActiveExerciseSets } from './ActiveExerciseSets';
import { ActiveWorkoutHeader } from './ActiveWorkoutHeader';
import { useWorkoutCheckpoint } from './hooks/useWorkoutCheckpoint';
import { clearActiveWorkoutScratchpad, type ActiveWorkoutScratchpad } from './activeWorkoutScratchpad';
import { useActiveWorkoutState } from './hooks/useActiveWorkoutState';
import { useActiveWorkoutTimers } from './hooks/useActiveWorkoutTimers';
import { useSmartWakeLock } from './hooks/useSmartWakeLock';
import { useWorkoutVoiceCoach, type RestStartVoiceInfo } from './hooks/useWorkoutVoiceCoach';
import { RestTimerPill } from './RestTimerPill';
import { WorkoutExitSheet } from './WorkoutExitSheet';
import { WorkoutProgressStrip } from './WorkoutProgressStrip';
import { WorkoutVoicePopover } from './WorkoutVoicePopover';

export function ActiveWorkoutView({
  template, exercises, sessions, warmedUp = false, initialScratchpad, vaultLocked = false,
  persistScratchpad = true, onQuickCreateExercise, onComplete, onFinishWhileLocked, onCancel,
}: {
  template: WorkoutTemplate; exercises: readonly CalisthenicsExercise[]; sessions: readonly WorkoutSession[];
  warmedUp?: boolean; initialScratchpad?: ActiveWorkoutScratchpad | null; vaultLocked?: boolean;
  persistScratchpad?: boolean;
  onQuickCreateExercise?: (name: string, kind?: WorkoutKind) => CalisthenicsExercise;
  onComplete: (session: WorkoutSession) => void;
  onFinishWhileLocked?: (draft: ActiveWorkoutScratchpad) => void;
  onCancel: () => void;
}) {
  const reduced = useReducedMotion();
  const exById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [showAllSets, setShowAllSets] = useState(false);
  const [manualWake, setManualWake] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);

  const coach = useWorkoutVoiceCoach(vaultLocked);

  const holdCallbackRef = useRef<() => void>(() => {});
  const restApiRef = useRef<{ startRest: (s: number, hint?: string | null, info?: RestStartVoiceInfo) => void; clearHold: () => void }>({
    startRest: () => {},
    clearHold: () => {},
  });

  const workout = useActiveWorkoutState({
    template, exById, warmedUp, initialScratchpad, vaultLocked, persistScratchpad,
    startRest: (s, hint, info) => restApiRef.current.startRest(s, hint, info),
    clearHold: () => restApiRef.current.clearHold(),
    onJumpExercise: coach.announceExerciseChange,
    onWorkoutFinish: () => coach.announceSessionDone(),
    onComplete: session => { live.finish(); onComplete(session); }, onFinishWhileLocked,
    onCancel: () => { live.finish(); onCancel(); },
  });

  const currentItem = workout.items[workout.focusIdx];
  const currentEx = currentItem ? exById.get(currentItem.exerciseId) : undefined;
  const nextTarget = currentItem?.sets.find(set => !set.completed)?.repsOrSec ?? currentItem?.targetRepsOrSec ?? 30;
  const currentExName = currentEx?.name ?? currentItem?.nameFallback ?? 'Ejercicio';
  const rawCue = !vaultLocked ? (currentEx?.cue || currentItem?.note || '') : '';
  holdCallbackRef.current = workout.completeFirstIncompleteSet;

  useEffect(() => {
    setShowAllSets(false);
  }, [workout.focusIdx]);

  useEffect(() => {
    if (!initialScratchpad && currentItem) {
      coach.announceWorkStart();
    }
  }, []);

  const currentMode = currentEx?.mode ?? currentItem?.modeFallback ?? 'reps';
  const setDurationSec = estimateSetDurationSec(nextTarget, currentMode, coach.prefs.secPerRep, currentItem?.tempo);
  const timers = useActiveWorkoutTimers({
    routine: { items: workout.items, exercises: exById, focus: workout.focusIdx, locked: vaultLocked },
    autoStart: coach.prefs.autoFlow && !pickerOpen && !confirmExit && !vaultLocked && !workout.showGuide &&
      Boolean(currentItem?.sets.some((set) => !set.completed)),
    coach,
    currentExName,
    currentMode,
    lastSet: currentItem?.sets.filter(set => !set.completed).length === 1,
    targetRepsOrSec: nextTarget,
    setDurationSec,
    restSeconds: currentItem?.restSeconds ?? 60,
    initialRest: initialScratchpad
      ? initialScratchpad
      : undefined,
    onHoldComplete: () => holdCallbackRef.current(),
  });
  const live = useWorkoutLive({
    enabled: !vaultLocked && persistScratchpad,
    startedAt: workout.startedAt,
    templateName: template.name,
    executionStyle: workout.executionStyle,
    items: workout.items,
    focus: workout.focusIdx,
    rest: timers.restLeftSec !== null
      ? { remainingSeconds: timers.restLeftSec, totalSeconds: timers.restTotalSec, paused: timers.restPaused }
      : null,
    apply: frame => {
      if (frame.focus !== workout.focusIdx && timers.restActive) timers.skipRest();
      workout.applyLiveFrame(frame);
    },
    onRestCommand: cmd => {
      if (cmd.action === 'skip') { timers.skipRest(); return; }
      if (cmd.action === 'pause') { if (timers.restActive && !timers.restPaused) timers.toggleRestPause(); return; }
      if (cmd.action === 'resume') { if (timers.restPaused) timers.toggleRestPause(); return; }
      if (cmd.action === 'adjust' && cmd.seconds) { if (timers.restActive) timers.adjustRest(cmd.seconds); return; }
      if (cmd.action === 'start') {
        const secs = cmd.seconds ?? currentItem?.restSeconds ?? 60;
        if (secs > 0) timers.startRest(secs, currentExName);
      }
    },
  });
  const markSet = (index: number) => {
    if (timers.holdInfo) timers.toggleHold();
    if (timers.restActive) timers.skipRest();
    workout.toggleSetDone(index);
  };
  restApiRef.current.startRest = timers.startRest;
  restApiRef.current.clearHold = timers.clearHold;

  const saveCheckpoint = useWorkoutCheckpoint(workout, timers, currentExName, persistScratchpad, vaultLocked);

  useSmartWakeLock({
    autoWake: Boolean(timers.holdInfo),
    manualLock: manualWake,
    backgroundAlertAtMs: timers.restEndAtMs,
    alertTitle: 'Descanso terminado',
    alertBody: 'Terminó el descanso.',
  });

  const handleExitAttempt = () => {
    coach.stop();
    if (vaultLocked) return onCancel();
    if (!persistScratchpad) return setConfirmExit(true);
    saveCheckpoint();
    clearActiveWorkoutScratchpad();
    onCancel();
  };
  const handleFinishAttempt = () => {
    if (workout.completedCount === 0) return workout.handleDiscardAndCancel();
    if (!vaultLocked && workout.completedCount < workout.totalSetsCount) return setConfirmExit(true);
    workout.handleFinish();
  };
  useBackHandler(true, handleExitAttempt, 'active-workout-exit');

  const groupMap = useMemo(() => getSupersetGroups(workout.items), [workout.items]);
  const currentGroup = workout.executionStyle === 'sets' ? groupMap.get(workout.focusIdx) : undefined;
  const easierEx = !vaultLocked && currentEx?.easierId ? exById.get(currentEx.easierId) : undefined;
  const harderEx = !vaultLocked && currentEx?.harderId ? exById.get(currentEx.harderId) : undefined;
  const currentHistory = useMemo(
    () => (!vaultLocked && currentItem ? computeExerciseHistory(currentItem.exerciseId, sessions) : null),
    [vaultLocked, currentItem, sessions],
  );

  const progress = workout.totalSetsCount > 0 ? workout.completedCount / workout.totalSetsCount : 0;
  const isLast = workout.items.length === 0 || workout.focusIdx >= workout.items.length - 1;
  const exerciseNames = workout.items.map((it) => exById.get(it.exerciseId)?.name ?? it.nameFallback);
  const doneInCurrentRound = workout.items.map((it) =>
    Boolean(it.sets[Math.max(0, workout.roundState.currentNumber - 1)]?.completed),
  );

  const primaryAction = resolvePrimaryWorkoutActionLabel({
    items: workout.items,
    focusIdx: workout.focusIdx,
    executionStyle: workout.executionStyle,
    exerciseNames,
    roundState: workout.roundState,
  });

  return (
    <div className="training-scope tr-focus workout-session mx-auto flex min-h-[calc(100svh-5rem)] w-full max-w-4xl flex-col justify-between gap-4 py-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
      {live.notice && <p role="status" className="text-center text-xs text-[var(--ink-soft)]">{live.notice}</p>}
      <ActiveWorkoutHeader
        position={workout.items.length > 1 ? `Ejercicio ${workout.focusIdx + 1} de ${workout.items.length}` : undefined}
        progress={progress}
        voiceControl={<WorkoutVoicePopover comments={timers.comments} showAutoFlow prefs={coach.prefs} engineLabel={coach.engineLabel} vaultLocked={vaultLocked} onPreview={coach.preview} previewing={coach.previewing} previewProvider={coach.previewProvider} onUpdate={coach.updatePrefs} onPreset={coach.applyPreset} onRepeat={coach.repeatLast} />}
        manualWake={manualWake}
        executionStyle={workout.executionStyle}
        vaultLocked={vaultLocked}
        canRemoveCurrent={workout.items.length > 0}
        onExit={handleExitAttempt}
        onToggleWake={() => setManualWake((v) => !v)}
        onSelectExecutionStyle={workout.setExecutionStyleLive}
        onAddSet={currentItem ? workout.addSet : undefined}
        onAddExercise={!vaultLocked ? () => setPickerOpen(true) : undefined}
        onRemoveCurrent={workout.removeCurrentToday}
      />

      {workout.items.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-4 py-12 text-center">
          <div className="space-y-1">
            <h2 className="text-xl font-semibold tracking-tight text-[var(--ink)]">Entreno libre</h2>
            <p className="text-sm text-[var(--ink-soft)]">Agrega lo que te provoque hacer hoy, a tu ritmo.</p>
          </div>
          {!vaultLocked && (
            <Button type="button" variant="primary" onClick={() => setPickerOpen(true)} className="inline-flex min-h-12 items-center gap-2 rounded-full px-5 text-sm font-medium">
              <Plus size={15} /> Agregar ejercicio
            </Button>
          )}
        </div>
      ) : currentItem ? (
        <motion.div
          key={workout.focusIdx}
          initial={reduced ? { opacity: 0 } : { opacity: 0, x: workout.direction * 18 }}
          animate={{ opacity: 1, x: 0 }}
          transition={beats.slide}
          className="workout-column mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center gap-4 text-center"
        >
          <WorkoutProgressStrip
            roundState={workout.roundState}
            exerciseNames={exerciseNames}
            focusIdx={workout.focusIdx}
            doneInCurrentRound={doneInCurrentRound}
            onSelectExercise={workout.goTo}
          />

          <div className="tr-stage">
            <div className="tr-instructions">
              <ActiveExerciseHeading
                name={currentExName} cue={rawCue} tempo={currentItem.tempo}
                groupLabel={currentGroup ? `${currentGroup.labelEs} ${currentGroup.position + 1}/${currentGroup.indices.length}` : undefined}
                exercise={currentEx} easierEx={easierEx} harderEx={harderEx} vaultLocked={vaultLocked}
                showGuide={workout.showGuide} onToggleGuide={() => workout.setShowGuide((v) => !v)}
                onSwapExercise={(ex) => { workout.updateCurrentItem({ exerciseId: ex.id, nameFallback: ex.name }); workout.setShowGuide(false); timers.clearHold(); }}
              />
            </div>
            <ActiveExerciseSets
              key={currentItem.exerciseId} exerciseId={currentItem.exerciseId} exercise={currentEx}
              targetRepsOrSec={nextTarget} setDurationSec={setDurationSec} autoFlow={coach.prefs.autoFlow}
              sets={currentItem.sets} activeSetIdx={workout.roundState.activeSetIdx} sessions={vaultLocked ? [] : sessions}
              holdState={timers.holdState} loadNote={currentItem.loadNote} exerciseNote={currentItem.exerciseNote}
              effort={currentItem.effort} lastLoadPlaceholder={currentHistory?.lastLoadNote} hidePrivateNotes={vaultLocked}
              showAllSets={showAllSets} onToggleShowAllSets={() => setShowAllSets((v) => !v)}
              onChangeLoadNote={(loadNote) => workout.updateCurrentItem({ loadNote })}
              onChangeExerciseNote={(exerciseNote) => workout.updateCurrentItem({ exerciseNote })}
              onChangeEffort={(effort) => workout.updateCurrentItem({ effort })}
              onToggleHold={timers.toggleHold} onToggleHoldPause={timers.toggleHoldPause} onAdjustHold={timers.adjustHold}
              onAdjustSet={workout.adjustSet} onToggleSetDone={markSet} onAddSet={workout.addSet}
            />
          </div>
        </motion.div>
      ) : null}

      <div className={'mx-auto w-full max-w-md space-y-3 ' + (timers.restActive ? 'sticky bottom-0 z-10 bg-[var(--bg-canvas)] pb-2' : '')}>
        <AnimatePresence>
          {timers.restLeftSec !== null && (
            <RestTimerPill
              remaining={timers.restLeftSec}
              total={timers.restTotalSec}
              hint={currentExName}
              paused={timers.restPaused}
              autoFlow={coach.prefs.autoFlow}
              onTogglePause={timers.toggleRestPause}
              onAdjust={timers.adjustRest}
              onSkip={timers.skipRest}
            />
          )}
        </AnimatePresence>

        {workout.items.length > 0 && !timers.restActive && (
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              if (primaryAction.isCompleteAction) markSet(workout.roundState.activeSetIdx);
              else {
                const next = nextPendingExercise(workout.items, workout.focusIdx);
                if (next < 0) workout.handleFinish();
                else workout.goTo(next);
              }
            }}
            className="tr-main-action tr-press flex h-14 min-h-14 w-full items-center justify-center gap-2 rounded-full px-6 text-base! font-medium"
          >
            {primaryAction.isCompleteAction && <Check size={18} strokeWidth={2.5} />}
            <span>{primaryAction.label}</span>
          </Button>
        )}

        <div className="tr-action-row grid grid-cols-[1fr_auto_1fr] items-center pt-1 text-sm">
          <button type="button" disabled={workout.focusIdx <= 0} onClick={() => workout.goTo(Math.max(0, workout.focusIdx - 1))} className="inline-flex min-h-12 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-1 text-[var(--ink-soft)] disabled:invisible">
            <ArrowLeft size={14} /> Anterior
          </button>
          {workout.completedCount > 0 ? (
            <button type="button" onClick={handleFinishAttempt} className="min-h-12 cursor-pointer rounded-full px-3 font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]">
              Terminar
            </button>
          ) : <span aria-hidden="true" />}
          <button type="button" disabled={isLast} onClick={() => workout.goTo(Math.min(workout.items.length - 1, workout.focusIdx + 1))} className="inline-flex justify-self-end min-h-12 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-1 text-[var(--ink-soft)] disabled:invisible">
            Siguiente <ArrowRight size={14} />
          </button>
        </div>
      </div>

      <WorkoutExitSheet
        open={confirmExit}
        completedCount={workout.completedCount}
        totalSetsCount={workout.totalSetsCount}
        onSave={() => { setConfirmExit(false); workout.handleFinish(); }}
        onContinue={() => setConfirmExit(false)}
        onDiscard={() => { setConfirmExit(false); workout.handleDiscardAndCancel(); }}
      />

      <AnimatePresence>
        {!vaultLocked && pickerOpen && (
          <ActiveExercisePickerSheet exercises={exercises} onPick={workout.addExerciseToday} onQuickCreate={onQuickCreateExercise} onClose={() => setPickerOpen(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}
