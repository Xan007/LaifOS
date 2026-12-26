import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  computeExerciseHistory,
  getSupersetGroups,
  resolvePrimaryWorkoutActionLabel,
  type CalisthenicsExercise,
  type WorkoutKind,
  type WorkoutSession,
  type WorkoutTemplate,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { useBackHandler } from '../../lib/navigation-history';
import { loadWorkoutAudioMode, nextWorkoutAudioMode, saveWorkoutAudioMode, type WorkoutAudioMode } from '../../lib/workout-audio';
import { beats } from '../../lib/motion';
import { ActiveExerciseHeading } from './ActiveExerciseHeading';
import { ActiveExercisePickerSheet } from './ActiveExercisePickerSheet';
import { ActiveExerciseSets } from './ActiveExerciseSets';
import { ActiveWorkoutHeader } from './ActiveWorkoutHeader';
import { writeActiveWorkoutScratchpad, type ActiveWorkoutScratchpad } from './activeWorkoutScratchpad';
import { useActiveWorkoutState } from './hooks/useActiveWorkoutState';
import { useActiveWorkoutTimers } from './hooks/useActiveWorkoutTimers';
import { useSmartWakeLock } from './hooks/useSmartWakeLock';
import { RestTimerPill } from './RestTimerPill';
import { WorkoutProgressStrip } from './WorkoutProgressStrip';

export function ActiveWorkoutView({
  template,
  exercises,
  sessions,
  warmedUp = false,
  initialScratchpad,
  vaultLocked = false,
  persistScratchpad = true,
  onQuickCreateExercise,
  onComplete,
  onFinishWhileLocked,
  onCancel,
}: {
  template: WorkoutTemplate;
  exercises: readonly CalisthenicsExercise[];
  sessions: readonly WorkoutSession[];
  warmedUp?: boolean;
  initialScratchpad?: ActiveWorkoutScratchpad | null;
  vaultLocked?: boolean;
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
  const [audioMode, setAudioMode] = useState<WorkoutAudioMode>(() => loadWorkoutAudioMode());
  const [manualWake, setManualWake] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);

  const holdCallbackRef = useRef<() => void>(() => {});
  const restApiRef = useRef<{ startRest: (s: number, hint?: string | null) => void; clearHold: () => void }>({
    startRest: () => {},
    clearHold: () => {},
  });

  const workout = useActiveWorkoutState({
    template, exById, warmedUp, initialScratchpad, vaultLocked, persistScratchpad,
    startRest: (s, hint) => restApiRef.current.startRest(s, hint),
    clearHold: () => restApiRef.current.clearHold(),
    onComplete, onFinishWhileLocked, onCancel,
  });

  const currentItem = workout.items[workout.focusIdx];
  const currentEx = currentItem ? exById.get(currentItem.exerciseId) : undefined;
  const currentExName = currentEx?.name ?? currentItem?.nameFallback ?? 'Ejercicio';
  holdCallbackRef.current = workout.completeFirstIncompleteSet;

  useEffect(() => {
    setShowAllSets(false);
  }, [workout.focusIdx]);

  const timers = useActiveWorkoutTimers({
    audioMode,
    currentExName,
    targetRepsOrSec: currentItem?.targetRepsOrSec ?? 30,
    restSeconds: currentItem?.restSeconds ?? 60,
    initialRest: initialScratchpad
      ? { restEndAtMs: initialScratchpad.restEndAtMs, restTotalSec: initialScratchpad.restTotalSec, restHint: initialScratchpad.restHint }
      : undefined,
    onHoldComplete: () => holdCallbackRef.current(),
  });
  restApiRef.current.startRest = timers.startRest;
  restApiRef.current.clearHold = timers.clearHold;

  useEffect(() => {
    if (!persistScratchpad) return;
    writeActiveWorkoutScratchpad(
      workout.buildScratchpad('active', {
        restEndAtMs: timers.restEndAtMs,
        restTotalSec: timers.restTotalSec,
        restHint: timers.restHint,
      }),
    );
  }, [persistScratchpad, workout.buildScratchpad, timers.restEndAtMs, timers.restTotalSec, timers.restHint]);

  useSmartWakeLock({
    autoWake: Boolean(timers.holdInfo),
    manualLock: manualWake,
    backgroundAlertAtMs: timers.restEndAtMs,
    alertTitle: 'Descanso terminado',
    alertBody: 'Terminó el descanso.',
  });

  const handleExitAttempt = () =>
    vaultLocked ? onCancel() : workout.completedCount > 0 ? setConfirmExit(true) : workout.handleDiscardAndCancel();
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
  const audioLabel = audioMode === 'voice' ? 'Voz' : audioMode === 'beeps' ? 'Pitidos' : 'Silencio';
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

  const rawCue = !vaultLocked ? (currentEx?.cue || currentItem?.note || '') : '';

  return (
    <div className="training-scope workout-live mx-auto flex min-h-[calc(100svh-5rem)] w-full max-w-xl flex-col justify-between gap-6 py-2 pb-10">
      <ActiveWorkoutHeader
        progress={progress}
        audioLabel={audioLabel}
        manualWake={manualWake}
        executionStyle={workout.executionStyle}
        showAllSets={showAllSets}
        canShowAllSets={(currentItem?.sets.length ?? 0) > 1}
        vaultLocked={vaultLocked}
        canRemoveCurrent={workout.items.length > 0}
        onExit={handleExitAttempt}
        onToggleAudio={() => { const n = nextWorkoutAudioMode(audioMode); setAudioMode(n); saveWorkoutAudioMode(n); }}
        onToggleWake={() => setManualWake((v) => !v)}
        onSelectExecutionStyle={workout.setExecutionStyleLive}
        onToggleShowAllSets={() => setShowAllSets((v) => !v)}
        onAddSet={currentItem ? workout.addSet : undefined}
        onAddExercise={!vaultLocked ? () => setPickerOpen(true) : undefined}
        onRemoveCurrent={workout.removeCurrentToday}
      />

      {confirmExit && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[var(--bg-elevated)] px-4 py-3 text-xs">
          <span className="text-[var(--ink)]">¿Salir de este entreno?</span>
          <div className="flex gap-2">
            <Button type="button" variant="quiet" onClick={() => setConfirmExit(false)}>Seguir</Button>
            <Button type="button" variant="quiet" onClick={workout.handleDiscardAndCancel}>Descartar</Button>
            <Button type="button" variant="primary" onClick={workout.handleFinish}>Guardar</Button>
          </div>
        </div>
      )}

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
          className="flex flex-1 flex-col justify-center space-y-6"
        >
          <WorkoutProgressStrip
            roundState={workout.roundState}
            exerciseNames={exerciseNames}
            focusIdx={workout.focusIdx}
            doneInCurrentRound={doneInCurrentRound}
            onSelectExercise={workout.goTo}
          />

          <ActiveExerciseHeading
            name={currentExName}
            cue={rawCue}
            tempo={currentItem.tempo}
            groupLabel={currentGroup ? `${currentGroup.labelEs} ${currentGroup.position + 1}/${currentGroup.indices.length}` : undefined}
            exercise={currentEx}
            easierEx={easierEx}
            harderEx={harderEx}
            vaultLocked={vaultLocked}
            showGuide={workout.showGuide}
            onToggleGuide={() => workout.setShowGuide((v) => !v)}
            onSwapExercise={(ex) => {
              workout.updateCurrentItem({ exerciseId: ex.id, nameFallback: ex.name });
              workout.setShowGuide(false);
              timers.clearHold();
            }}
          />

          <ActiveExerciseSets
            key={currentItem.exerciseId}
            exerciseId={currentItem.exerciseId}
            exercise={currentEx}
            targetRepsOrSec={currentItem.targetRepsOrSec}
            sets={currentItem.sets}
            activeSetIdx={workout.roundState.activeSetIdx}
            sessions={vaultLocked ? [] : sessions}
            holdState={timers.holdState}
            loadNote={currentItem.loadNote}
            exerciseNote={currentItem.exerciseNote}
            effort={currentItem.effort}
            lastLoadPlaceholder={currentHistory?.lastLoadNote}
            hidePrivateNotes={vaultLocked}
            showAllSets={showAllSets}
            onToggleShowAllSets={() => setShowAllSets((v) => !v)}
            onChangeLoadNote={(loadNote) => workout.updateCurrentItem({ loadNote })}
            onChangeExerciseNote={(exerciseNote) => workout.updateCurrentItem({ exerciseNote })}
            onChangeEffort={(effort) => workout.updateCurrentItem({ effort })}
            onToggleHold={timers.toggleHold}
            onAdjustSet={workout.adjustSet}
            onToggleSetDone={workout.toggleSetDone}
            onAddSet={workout.addSet}
          />
        </motion.div>
      ) : null}

      <div className={timers.restEndAtMs ? 'sticky bottom-0 z-10 space-y-3 bg-[var(--bg-canvas)] pb-2' : 'space-y-3'}>
        <AnimatePresence>
          {timers.restLeftSec !== null && (
            <RestTimerPill end={timers.restEndAtMs ?? 0} total={timers.restTotalSec} hint={timers.restHint ?? currentExName} onAdjust={timers.adjustRest} onSkip={timers.skipRest} />
          )}
        </AnimatePresence>

        {timers.restEndAtMs && primaryAction.label.startsWith('Sigue:') ? (
          <p className="text-center text-sm text-[var(--ink-soft)]">{primaryAction.label}</p>
        ) : null}
        {workout.items.length > 0 && !timers.restEndAtMs && (
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              if (primaryAction.isCompleteAction) workout.toggleSetDone(workout.roundState.activeSetIdx);
              else if (!workout.roundState.allFinished && !isLast) workout.goTo(Math.min(workout.items.length - 1, workout.focusIdx + 1));
              else workout.handleFinish();
            }}
            className="tr-press flex h-14 min-h-14 w-full items-center justify-center gap-2 rounded-full px-6 text-base font-medium"
          >
            {primaryAction.isCompleteAction && <Check size={18} strokeWidth={2.5} />}
            <span>{primaryAction.label}</span>
          </Button>
        )}

        <div className="flex items-center justify-between pt-1 text-xs">
          <button type="button" disabled={workout.focusIdx <= 0} onClick={() => workout.goTo(Math.max(0, workout.focusIdx - 1))} className="inline-flex min-h-12 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[var(--ink-soft)] disabled:opacity-35">
            <ArrowLeft size={14} /> Anterior
          </button>
          {workout.completedCount > 0 ? (
            <button type="button" onClick={workout.handleFinish} className="min-h-12 cursor-pointer rounded-full px-3 font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]">
              Terminar
            </button>
          ) : <span aria-hidden="true" />}
          <button type="button" disabled={isLast} onClick={() => workout.goTo(Math.min(workout.items.length - 1, workout.focusIdx + 1))} className="inline-flex min-h-12 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[var(--ink-soft)] disabled:opacity-35">
            Siguiente <ArrowRight size={14} />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {!vaultLocked && pickerOpen && (
          <ActiveExercisePickerSheet exercises={exercises} onPick={workout.addExerciseToday} onQuickCreate={onQuickCreateExercise} onClose={() => setPickerOpen(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}
