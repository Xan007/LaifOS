import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronDown, Sun, Volume2, VolumeX } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { CalisthenicsExercise, SetEffort, WorkoutEntryLog, WorkoutSession, WorkoutTemplate } from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { useBackHandler } from '../../lib/navigation-history';
import { playCheckSoft, triggerHaptic } from '../../lib/sound-haptics';
import {
  cueCountdown, cuePrepStart, cueRestStart, cueWorkStart,
  loadWorkoutAudioMode, nextWorkoutAudioMode, saveWorkoutAudioMode, type WorkoutAudioMode,
} from '../../lib/workout-audio';
import { beats, SPRING_TACTILE } from '../../lib/motion';
import { ActiveExerciseSets, type ActiveHoldState } from './ActiveExerciseSets';
import { useSmartWakeLock } from './hooks/useSmartWakeLock';
import { RestTimerPill } from './RestTimerPill';
import { VideoReferenceCard } from './VideoReferenceCard';

interface ActiveExerciseState {
  exerciseId: string;
  targetSets: number;
  targetRepsOrSec: number;
  restSeconds: number;
  note?: string;
  sets: Array<{ repsOrSec: number; completed: boolean; effort?: SetEffort }>;
}

const PREP_SEC = 5;

export function ActiveWorkoutView({
  template,
  exercises,
  sessions,
  onComplete,
  onCancel,
}: {
  template: WorkoutTemplate;
  exercises: readonly CalisthenicsExercise[];
  sessions: readonly WorkoutSession[];
  onComplete: (session: WorkoutSession) => void;
  onCancel: () => void;
}) {
  const reduced = useReducedMotion();
  const startedAtRef = useRef(new Date().toISOString());
  const exById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const [items, setItems] = useState<ActiveExerciseState[]>(() =>
    template.exercises.map((tplEx) => ({
      exerciseId: tplEx.exerciseId,
      targetSets: tplEx.targetSets,
      targetRepsOrSec: tplEx.targetRepsOrSec,
      restSeconds: tplEx.restSeconds,
      note: tplEx.note,
      sets: Array.from({ length: tplEx.targetSets }, () => ({ repsOrSec: tplEx.targetRepsOrSec, completed: false, effort: 'good' as SetEffort })),
    })),
  );
  const [focusIdx, setFocusIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const [showGuide, setShowGuide] = useState(false);
  const [audioMode, setAudioMode] = useState<WorkoutAudioMode>(() => loadWorkoutAudioMode());
  const [manualWake, setManualWake] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);

  // Timestamp-based rest & hold timers (immune to background suspension).
  const [restEndAtMs, setRestEndAtMs] = useState<number | null>(null);
  const [restTotalSec, setRestTotalSec] = useState(0);
  const [holdInfo, setHoldInfo] = useState<{ phase: 'prep' | 'hold'; startedAtMs: number; durationSec: number } | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lastCueRef = useRef('');

  useEffect(() => {
    if (!restEndAtMs && !holdInfo) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 120);
    return () => window.clearInterval(timer);
  }, [restEndAtMs, holdInfo]);

  const currentItem = items[focusIdx];
  const currentEx = currentItem ? exById.get(currentItem.exerciseId) : undefined;
  const easierEx = currentEx?.easierId ? exById.get(currentEx.easierId) : undefined;
  const harderEx = currentEx?.harderId ? exById.get(currentEx.harderId) : undefined;
  const progress = items.length ? (focusIdx + 1) / items.length : 1;
  const completedCount = items.reduce((s, it) => s + it.sets.filter((st) => st.completed).length, 0);
  const isLast = focusIdx >= items.length - 1;

  const restLeftSec = restEndAtMs ? Math.max(0, Math.ceil((restEndAtMs - nowMs) / 1000)) : null;

  useEffect(() => {
    if (restEndAtMs && nowMs >= restEndAtMs) {
      cueWorkStart(audioMode);
      setRestEndAtMs(null);
    }
  }, [restEndAtMs, nowMs, audioMode]);

  const startRest = (seconds: number) => {
    if (seconds <= 0) return;
    setRestTotalSec(seconds);
    setRestEndAtMs(Date.now() + seconds * 1000);
    setNowMs(Date.now());
  };

  const holdState: ActiveHoldState | null = useMemo(() => {
    if (!holdInfo) return null;
    const durMs = holdInfo.durationSec * 1000;
    const elapsed = Math.max(0, nowMs - holdInfo.startedAtMs);
    const remMs = Math.max(0, durMs - elapsed);
    const secCeil = Math.ceil(remMs / 1000);
    return {
      ...holdInfo,
      remainingMs: remMs,
      progress: durMs > 0 ? Math.min(1, elapsed / durMs) : 1,
      countdownTick: secCeil >= 1 && secCeil <= 3 ? (secCeil as 3 | 2 | 1) : null,
    };
  }, [holdInfo, nowMs]);

  useEffect(() => {
    if (!holdState || !currentItem) return;
    if (holdState.countdownTick) {
      const key = `${holdState.phase}:${holdState.countdownTick}`;
      if (lastCueRef.current !== key) {
        lastCueRef.current = key;
        cueCountdown(audioMode, holdState.countdownTick);
      }
    }
    if (holdState.remainingMs <= 0) {
      if (holdState.phase === 'prep') {
        lastCueRef.current = '';
        cueWorkStart(audioMode, currentEx?.name);
        setHoldInfo({ phase: 'hold', startedAtMs: Date.now(), durationSec: currentItem.targetRepsOrSec });
      } else {
        setHoldInfo(null);
        cueRestStart(audioMode);
        const firstIncomplete = currentItem.sets.findIndex((s) => !s.completed);
        if (firstIncomplete >= 0) {
          setItems((prev) => prev.map((it, i) => (i !== focusIdx ? it : { ...it, sets: it.sets.map((s, si) => (si === firstIncomplete ? { ...s, completed: true } : s)) })));
        }
        startRest(currentItem.restSeconds);
      }
    }
  }, [holdState, currentItem, currentEx?.name, focusIdx, audioMode]);

  useSmartWakeLock({
    autoWake: Boolean(holdInfo),
    manualLock: manualWake,
    backgroundAlertAtMs: restEndAtMs,
    alertTitle: 'Descanso terminado',
    alertBody: currentEx ? `Siguiente serie de ${currentEx.name}` : 'Listo para seguir.',
  });

  const handleExitAttempt = () => (completedCount > 0 ? setConfirmExit(true) : onCancel());
  useBackHandler(true, handleExitAttempt, 'active-workout-exit');

  const swapExercise = (nextEx: CalisthenicsExercise) => {
    triggerHaptic('selection');
    setItems((prev) => prev.map((it, i) => (i === focusIdx ? { ...it, exerciseId: nextEx.id } : it)));
    setShowGuide(false);
    setHoldInfo(null);
  };

  const updateSet = (setIdx: number, patch: Partial<ActiveExerciseState['sets'][number]>) => {
    setItems((prev) => prev.map((it, i) => (i !== focusIdx ? it : { ...it, sets: it.sets.map((s, si) => (si === setIdx ? { ...s, ...patch } : s)) })));
  };

  const toggleSetDone = (setIdx: number) => {
    if (!currentItem) return;
    const nextDone = !currentItem.sets[setIdx]!.completed;
    updateSet(setIdx, { completed: nextDone });
    if (nextDone) {
      playCheckSoft();
      triggerHaptic('light');
      startRest(currentItem.restSeconds);
    }
  };

  const handleFinish = () => {
    if (completedCount === 0) { onCancel(); return; }
    const now = new Date().toISOString();
    const entries: WorkoutEntryLog[] = items.map((it) => ({ exerciseId: it.exerciseId, exerciseName: exById.get(it.exerciseId)?.name, sets: it.sets }));
    onComplete({ id: crypto.randomUUID(), templateId: template.id, templateName: template.name, startedAt: startedAtRef.current, finishedAt: now, entries, updatedAt: now, deletedAt: null });
  };

  const goTo = (nextIdx: number) => {
    setDirection(nextIdx > focusIdx ? 1 : -1);
    setFocusIdx(nextIdx);
    setShowGuide(false);
    setHoldInfo(null);
  };

  const audioLabel = audioMode === 'voice' ? 'Voz' : audioMode === 'beeps' ? 'Pitidos' : 'Silencio';

  return (
    <div className="training-scope mx-auto flex min-h-[calc(100svh-8rem)] w-full max-w-2xl flex-col gap-5 py-2 pb-24 md:pb-6">
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button type="button" onClick={handleExitAttempt} className="inline-flex min-h-9 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">
            <ArrowLeft size={14} /> Salir
          </button>
          <span className="text-xs font-medium text-[var(--ink-soft)]">{items.length ? `${focusIdx + 1} de ${items.length}` : template.name}</span>
          <div className="flex items-center gap-1.5">
            <button type="button" onClick={() => { const n = nextWorkoutAudioMode(audioMode); setAudioMode(n); saveWorkoutAudioMode(n); }} className="inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-full bg-[var(--bg-inset)] px-2.5 text-[11px] text-[var(--ink-soft)]" title={audioLabel}>
              {audioMode === 'muted' ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>
            <button type="button" aria-pressed={manualWake} onClick={() => setManualWake((v) => !v)} title="Pantalla fija" className={`grid size-8 cursor-pointer place-items-center rounded-full ${manualWake ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'bg-[var(--bg-inset)] text-[var(--ink-soft)]'}`}>
              <Sun size={13} />
            </button>
          </div>
        </div>
        <div className="h-1 w-full overflow-hidden rounded-full bg-[var(--bg-inset)]">
          <motion.div className="h-full origin-left rounded-full bg-[var(--accent)]" initial={false} animate={{ scaleX: progress }} transition={reduced ? { duration: 0 } : SPRING_TACTILE} />
        </div>
      </div>

      {confirmExit && (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--bg-elevated)] px-4 py-3 text-xs">
          <span className="text-[var(--ink)]">¿Salir sin guardar?</span>
          <div className="flex gap-2">
            <Button type="button" variant="quiet" onClick={() => setConfirmExit(false)}>Seguir</Button>
            <Button type="button" variant="primary" onClick={handleFinish}>Guardar y salir</Button>
          </div>
        </div>
      )}

      <AnimatePresence>
        {restLeftSec !== null && (
          <RestTimerPill
            remaining={restLeftSec}
            total={restTotalSec}
            onAdjust={(delta) => {
              setRestEndAtMs((prev) => (prev ? Math.max(Date.now(), prev + delta * 1000) : null));
              setRestTotalSec((t) => Math.max(15, t + delta));
            }}
            onSkip={() => setRestEndAtMs(null)}
          />
        )}
      </AnimatePresence>

      {currentItem && (
        <motion.div key={focusIdx} initial={reduced ? { opacity: 0 } : { opacity: 0, x: direction * 24 }} animate={{ opacity: 1, x: 0 }} transition={beats.slide} className="flex-1 space-y-6 pt-1">
          <div className="space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--ink)]">{currentEx?.name ?? 'Ejercicio'}</h2>
            {(currentEx?.cue || currentItem.note) && <p className="text-sm leading-relaxed text-[var(--ink-soft)]">{currentEx?.cue || currentItem.note}</p>}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {easierEx && <button type="button" onClick={() => swapExercise(easierEx)} className="cursor-pointer rounded-full bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">Más fácil: {easierEx.name}</button>}
              {harderEx && <button type="button" onClick={() => swapExercise(harderEx)} className="cursor-pointer rounded-full bg-[var(--bg-inset)] px-3 py-1.5 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]">Más difícil: {harderEx.name}</button>}
              {(currentEx?.notes || (currentEx?.mediaLinks.length ?? 0) > 0) && (
                <button type="button" onClick={() => setShowGuide((v) => !v)} className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs text-[var(--accent)]">
                  Referencia <ChevronDown size={13} className={showGuide ? 'rotate-180 transition-transform' : 'transition-transform'} />
                </button>
              )}
            </div>
          </div>
          {showGuide && currentEx && (
            <div className="space-y-3 border-y border-[var(--line)] py-4">
              {currentEx.notes && <p className="whitespace-pre-line text-sm leading-relaxed text-[var(--ink-soft)]">{currentEx.notes}</p>}
              {currentEx.mediaLinks.map((link) => <VideoReferenceCard key={link.id} link={link} defaultExpanded={currentEx.mediaLinks.length === 1} />)}
            </div>
          )}
          <ActiveExerciseSets
            exerciseId={currentItem.exerciseId}
            exercise={currentEx}
            targetRepsOrSec={currentItem.targetRepsOrSec}
            sets={currentItem.sets}
            sessions={sessions}
            holdState={holdState}
            onToggleHold={() => {
              if (holdInfo) { setHoldInfo(null); return; }
              lastCueRef.current = '';
              cuePrepStart(audioMode);
              setNowMs(Date.now());
              setHoldInfo({ phase: 'prep', startedAtMs: Date.now(), durationSec: PREP_SEC });
            }}
            onUpdateSet={updateSet}
            onToggleSetDone={toggleSetDone}
          />
        </motion.div>
      )}

      <div className="flex items-center justify-between border-t border-[var(--line)] pt-4">
        <button type="button" disabled={focusIdx <= 0} onClick={() => goTo(Math.max(0, focusIdx - 1))} className="inline-flex min-h-10 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-3 text-sm text-[var(--ink-soft)] disabled:opacity-40">
          <ArrowLeft size={15} /> Anterior
        </button>
        {!isLast ? (
          <Button type="button" variant="primary" onClick={() => goTo(Math.min(items.length - 1, focusIdx + 1))} className="inline-flex min-h-10 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-5 text-sm font-medium">
            Siguiente <ArrowRight size={15} />
          </Button>
        ) : (
          <Button type="button" variant="primary" onClick={handleFinish} className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-full px-5 text-sm font-medium">
            Terminar sesión
          </Button>
        )}
      </div>
    </div>
  );
}
