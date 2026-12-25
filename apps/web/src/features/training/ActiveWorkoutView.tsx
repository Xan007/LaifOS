import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Plus } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  computeExerciseHistory,
  getSupersetGroups,
  type CalisthenicsExercise,
  type WorkoutKind,
  type WorkoutSession,
  type WorkoutTemplate,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { useBackHandler } from '../../lib/navigation-history';
import { triggerHaptic } from '../../lib/sound-haptics';
import { loadWorkoutAudioMode, nextWorkoutAudioMode, saveWorkoutAudioMode, type WorkoutAudioMode } from '../../lib/workout-audio';
import { beats } from '../../lib/motion';
import { ActiveExercisePickerSheet } from './ActiveExercisePickerSheet';
import { ActiveExerciseSets } from './ActiveExerciseSets';
import { ActiveWorkoutHeader } from './ActiveWorkoutHeader';
import { writeActiveWorkoutScratchpad, type ActiveWorkoutScratchpad } from './activeWorkoutScratchpad';
import { useActiveWorkoutState } from './hooks/useActiveWorkoutState';
import { useActiveWorkoutTimers } from './hooks/useActiveWorkoutTimers';
import { useSmartWakeLock } from './hooks/useSmartWakeLock';
import { RestTimerPill } from './RestTimerPill';
import { VideoReferenceCard } from './VideoReferenceCard';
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
  const [audioMode, setAudioMode] = useState<WorkoutAudioMode>(() => loadWorkoutAudioMode());
  const [manualWake, setManualWake] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);

  const holdCallbackRef = useRef<() => void>(() => {});
  const restApiRef = useRef<{ startRest: (s: number, hint?: string | null) => void; clearHold: () => void }>({
    startRest: () => {},
    clearHold: () => {},
  });

  const workout = useActiveWorkoutState({
    template,
    exById,
    warmedUp,
    initialScratchpad,
    vaultLocked,
    persistScratchpad,
    startRest: (s, hint) => restApiRef.current.startRest(s, hint),
    clearHold: () => restApiRef.current.clearHold(),
    onComplete,
    onFinishWhileLocked,
    onCancel,
  });

  const currentItem = workout.items[workout.focusIdx];
  const currentEx = currentItem ? exById.get(currentItem.exerciseId) : undefined;
  const currentExName = currentEx?.name ?? currentItem?.nameFallback ?? 'Ejercicio';

  holdCallbackRef.current = workout.completeFirstIncompleteSet;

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
    alertBody: `Siguiente serie de ${currentExName}`,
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
  const currentHasPending = Boolean(currentItem?.sets.some((s) => !s.completed));
  const audioLabel = audioMode === 'voice' ? 'Voz' : audioMode === 'beeps' ? 'Pitidos' : 'Silencio';
  const exerciseNames = workout.items.map((it) => exById.get(it.exerciseId)?.name ?? it.nameFallback);
  const doneInCurrentRound = workout.items.map((it) =>
    Boolean(it.sets[Math.max(0, workout.roundState.currentNumber - 1)]?.completed),
  );
  const remainingInRound = workout.executionStyle === 'circuit' ? doneInCurrentRound.filter((d) => !d).length : 0;
  const thumbActionLabel = currentHasPending
    ? workout.executionStyle === 'circuit' && workout.items.length > 1
      ? workout.totalSetsCount - workout.completedCount === 1
        ? 'Última serie hecha'
        : remainingInRound === 1
          ? `Cerrar vuelta ${workout.roundState.currentNumber}`
          : 'Listo — siguiente'
      : 'Serie hecha'
    : workout.roundState.allFinished || isLast
      ? 'Terminar entreno'
      : 'Siguiente ejercicio';

  return (
    <div className="training-scope mx-auto flex min-h-[calc(100svh-5rem)] w-full max-w-2xl flex-col gap-5 py-2 pb-10">
      <ActiveWorkoutHeader
        title={workout.items.length ? `${workout.focusIdx + 1} de ${workout.items.length}` : template.name}
        progress={progress}
        audioMode={audioMode}
        audioLabel={audioLabel}
        manualWake={manualWake}
        executionStyle={workout.executionStyle}
        vaultLocked={vaultLocked}
        canRemoveCurrent={workout.items.length > 0}
        onExit={handleExitAttempt}
        onToggleAudio={() => { const n = nextWorkoutAudioMode(audioMode); setAudioMode(n); saveWorkoutAudioMode(n); }}
        onToggleWake={() => setManualWake((v) => !v)}
        onToggleRotationMode={workout.toggleExecutionStyle}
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
            <Button type="button" variant="primary" onClick={() => setPickerOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-full px-5 text-sm font-medium">
              <Plus size={15} /> Agregar ejercicio
            </Button>
          )}
        </div>
      ) : currentItem ? (
        <motion.div key={workout.focusIdx} initial={reduced ? { opacity: 0 } : { opacity: 0, x: workout.direction * 20 }} animate={{ opacity: 1, x: 0 }} transition={beats.slide} className="flex-1 space-y-5 pt-1">
          <WorkoutProgressStrip
            roundState={workout.roundState}
            exerciseNames={exerciseNames}
            focusIdx={workout.focusIdx}
            doneInCurrentRound={doneInCurrentRound}
            onAdjustCount={workout.adjustCount}
            onSelectExercise={workout.goTo}
          />
          <div className="space-y-1.5">
            {currentGroup && (
              <span className="block text-[11px] font-medium tracking-[0.06em] uppercase text-[var(--accent)]">
                {currentGroup.labelEs} {currentGroup.position + 1}/{currentGroup.indices.length}
              </span>
            )}
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">{currentExName}</h2>
            {!vaultLocked && (currentEx?.cue || currentItem.note) && <p className="text-sm leading-relaxed text-[var(--ink-soft)]">{currentEx?.cue || currentItem.note}</p>}
            {currentItem.tempo && <p className="text-xs tabular-nums text-[var(--ink-faint)]">Tempo {currentItem.tempo}</p>}
            {currentHistory?.lastNote && <p className="truncate text-xs text-[var(--ink-faint)]">Última vez: {currentHistory.lastNote}</p>}
            {!vaultLocked && (easierEx || harderEx || currentEx?.notes || (currentEx?.mediaLinks.length ?? 0) > 0) && (
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {easierEx && <button type="button" onClick={() => { triggerHaptic('selection'); workout.updateCurrentItem({ exerciseId: easierEx.id, nameFallback: easierEx.name }); workout.setShowGuide(false); timers.clearHold(); }} className="tr-press cursor-pointer rounded-full bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">Más fácil: {easierEx.name}</button>}
                {harderEx && <button type="button" onClick={() => { triggerHaptic('selection'); workout.updateCurrentItem({ exerciseId: harderEx.id, nameFallback: harderEx.name }); workout.setShowGuide(false); timers.clearHold(); }} className="tr-press cursor-pointer rounded-full bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">Más difícil: {harderEx.name}</button>}
                {(currentEx?.notes || (currentEx?.mediaLinks.length ?? 0) > 0) && (
                  <button type="button" onClick={() => workout.setShowGuide((v) => !v)} className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-[var(--accent)]">
                    Referencia <ChevronDown size={13} className={workout.showGuide ? 'rotate-180 transition-transform' : 'transition-transform'} />
                  </button>
                )}
              </div>
            )}
          </div>
          {!vaultLocked && workout.showGuide && currentEx && (
            <div className="space-y-3 border-y border-[var(--line)] py-4">
              {currentEx.notes && <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--ink-soft)]">{currentEx.notes}</p>}
              {currentEx.mediaLinks.map((link) => <VideoReferenceCard key={link.id} link={link} defaultExpanded={currentEx.mediaLinks.length === 1} />)}
            </div>
          )}
          <ActiveExerciseSets
            key={currentItem.exerciseId}
            exerciseId={currentItem.exerciseId}
            exercise={currentEx}
            targetRepsOrSec={currentItem.targetRepsOrSec}
            sets={currentItem.sets}
            sessions={vaultLocked ? [] : sessions}
            holdState={timers.holdState}
            loadNote={currentItem.loadNote}
            exerciseNote={currentItem.exerciseNote}
            effort={currentItem.effort}
            lastLoadPlaceholder={currentHistory?.lastLoadNote}
            hideSetCounter
            hidePrivateNotes={vaultLocked}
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

      <div className="space-y-3">
        <AnimatePresence>
          {timers.restLeftSec !== null && (
            <RestTimerPill remaining={timers.restLeftSec} total={timers.restTotalSec} hint={timers.restHint} onAdjust={timers.adjustRest} onSkip={timers.skipRest} />
          )}
        </AnimatePresence>

        {workout.items.length > 0 && (
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              if (currentHasPending) workout.toggleSetDone(workout.roundState.activeSetIdx);
              else if (!workout.roundState.allFinished && !isLast) workout.goTo(Math.min(workout.items.length - 1, workout.focusIdx + 1));
              else workout.handleFinish();
            }}
            className="tr-press flex h-14 min-h-14 w-full items-center justify-center gap-2 rounded-full px-6 text-base font-medium"
          >
            {currentHasPending && <Check size={18} strokeWidth={2.5} />}
            <span>{thumbActionLabel}</span>
          </Button>
        )}

        <div className="flex items-center justify-between border-t border-[var(--line)] pt-2.5 text-xs">
          <button type="button" disabled={workout.focusIdx <= 0} onClick={() => workout.goTo(Math.max(0, workout.focusIdx - 1))} className="inline-flex min-h-9 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[var(--ink-soft)] disabled:opacity-35">
            <ArrowLeft size={14} /> Anterior
          </button>
          {workout.completedCount > 0 ? (
            <button type="button" onClick={workout.handleFinish} className="min-h-9 cursor-pointer rounded-full px-3 font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]">Terminar entreno</button>
          ) : <span aria-hidden="true" />}
          <button type="button" disabled={isLast} onClick={() => workout.goTo(Math.min(workout.items.length - 1, workout.focusIdx + 1))} className="inline-flex min-h-9 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-[var(--ink-soft)] disabled:opacity-35">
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
