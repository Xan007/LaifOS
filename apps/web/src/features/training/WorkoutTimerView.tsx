import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, SkipBack, SkipForward, Sun } from 'lucide-react';
import {
  createTimerState, incrementAmrapRound, pauseTimer, recordStopwatchLap,
  resolveTimerSnapshot, resumeTimer, stepTimerPhase,
  type TimerPhase, type TimerPresetConfig, type TimerState,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { useBackHandler } from '../../lib/navigation-history';
import { unlockWorkoutAudio } from '../../lib/voice-engine/pcm-player';
import { useSmartWakeLock } from './hooks/useSmartWakeLock';
import { useWorkoutVoiceCoach } from './hooks/useWorkoutVoiceCoach';
import { WorkoutRingClock } from './WorkoutRingClock';
import { WorkoutTimerExtras } from './WorkoutTimerExtras';
import { WorkoutVoicePopover } from './WorkoutVoicePopover';

export function resolveTimerNextDisplay(timeline: readonly TimerPhase[], phaseIndex: number): string | null {
  const current = timeline[phaseIndex];
  const next = timeline[phaseIndex + 1];
  if (!current || !next) return null;
  if (current.kind === 'prep') {
    const secondWork = timeline.slice(phaseIndex + 2).find((p) => p.kind === 'work' && p.label !== current.label);
    return secondWork ? `Después: ${secondWork.label}` : null;
  }
  if (current.kind === 'rest' || current.kind === 'cycle_rest') return `Siguiente: ${next.label}`;
  if (next.kind === 'rest' || next.kind === 'cycle_rest') {
    const afterRest = timeline[phaseIndex + 2];
    return afterRest ? `Después: ${afterRest.label}` : null;
  }
  return next.label !== current.label ? `Siguiente: ${next.label}` : null;
}

export function WorkoutTimerView({
  title,
  config,
  variant = 'timer',
  skipToActionLabel,
  onSkipToAction,
  onFinish,
  onExit,
}: {
  title: string;
  config: TimerPresetConfig;
  variant?: 'timer' | 'warmup' | 'mobility';
  skipToActionLabel?: string;
  onSkipToAction?: () => void;
  onFinish: (info: { startedAt: string; finishedAt: string; roundsDone: number }) => void;
  onExit: () => void;
}) {
  const coach = useWorkoutVoiceCoach();
  const startedAtRef = useRef(new Date().toISOString());
  const [state, setState] = useState<TimerState>(() => {
    const prepSeconds =
      config.mode === 'stopwatch'
        ? 0
        : config.prepSeconds > 0
          ? config.prepSeconds
          : coach.prefs.prepSeconds;
    return createTimerState({ ...config, prepSeconds }, Date.now(), true);
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [manualWake, setManualWake] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const firedCuesRef = useRef<Set<string>>(new Set());
  const finishedFiredRef = useRef(false);

  const resolved = resolveTimerSnapshot(state, nowMs);
  const snap = resolved.snapshot;

  useEffect(() => {
    if (resolved.state !== state) setState(resolved.state);
  }, [resolved.state, state]);

  useEffect(() => {
    if (snap.status !== 'running') return;
    let timer: number | undefined;
    const resume = () => {
      window.clearTimeout(timer);
      if (document.hidden) return;
      const now = Date.now();
      setNowMs(now);
      // Align the next paint with the clock so delayed frames don't shift later ticks.
      const elapsed = Math.max(0, now - state.phaseStartedAtMs);
      timer = window.setTimeout(resume, Math.min(200, 1000 - elapsed % 1000));
    };
    resume();
    document.addEventListener('visibilitychange', resume);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', resume);
    };
  }, [snap.status, state.phaseStartedAtMs]);

  useEffect(() => {
    if (snap.status === 'finished' && !finishedFiredRef.current) {
      finishedFiredRef.current = true;
      if (variant !== 'warmup') coach.announceSessionDone();
      onFinish({ startedAt: startedAtRef.current, finishedAt: new Date().toISOString(), roundsDone: config.mode === 'amrap' ? snap.amrapRounds : snap.currentPhase.round });
      return;
    }
    if (snap.status !== 'running') return;
    const fireOnce = (key: string, fn: () => void) => {
      if (firedCuesRef.current.has(key)) return;
      firedCuesRef.current.add(key);
      fn();
    };
    const { kind, label, durationSec } = snap.currentPhase;
    const isRest = kind === 'rest' || kind === 'cycle_rest';
    const isWork = kind === 'work' || kind === 'amrap';
    const secCeil = durationSec > 0 ? Math.ceil(snap.remainingMs / 1000) : 0;

    if (snap.elapsedMs < 900) {
      fireOnce(`phase:${snap.phaseIndex}`, () => {
        const prevKind = state.timeline[snap.phaseIndex - 1]?.kind;
        if (kind === 'prep') coach.announcePrep(snap.nextPhase?.label ?? label, snap.nextPhase?.durationSec);
        else if (isRest) coach.announceRestStart({ restSeconds: durationSec, nextName: snap.nextPhase?.label, nextTarget: snap.nextPhase?.durationSec, nextMode: 'hold' });
        else if (isWork) coach.announceWorkStart(prevKind === 'prep' ? undefined : label, prevKind === 'prep' ? undefined : durationSec);
      });
    }
    if (isWork && durationSec >= 55 && secCeil === 30) fireOnce(`cp30:${snap.phaseIndex}`, () => coach.announceTimeCheckpoint(30));
    if (snap.halfwayReached && Math.abs(durationSec / 2 - 30) > 3) fireOnce(`half:${snap.phaseIndex}`, () => coach.announceHalfway());
    if (isWork && durationSec >= 25 && secCeil > 12 && snap.progress >= 0.68 && snap.progress < 0.78) {
      fireOnce(`cheer:${snap.phaseIndex}`, () => coach.announceCheer());
    }
    if (snap.tenSecWarn || snap.emomTenSecWarn) fireOnce(`ten:${snap.phaseIndex}`, () => coach.announceTenSeconds());
    if (isRest && durationSec >= 45 && secCeil === 15) fireOnce(`rcp15:${snap.phaseIndex}`, () => coach.announceTimeCheckpoint(15));
    const warnAt = durationSec >= 10 ? 8 : 6;
    if (isRest && durationSec >= 8 && secCeil === warnAt) fireOnce('next:' + snap.phaseIndex, () => coach.announceRestWarning(snap.nextPhase?.label));
    if (snap.countdownTick5 && (kind !== 'prep' || (snap.countdownTick5 <= 3 && snap.elapsedMs >= 1400))) {
      fireOnce(`tick:${snap.phaseIndex}:${snap.countdownTick5}`, () => coach.announceCountdown(snap.countdownTick5!));
    }
    if (secCeil >= 1 && (isWork || isRest || kind === 'prep')) fireOnce(`sec:${snap.phaseIndex}:${secCeil}`, () => coach.announceSecondTick(secCeil, durationSec));
  }, [snap, coach, config.mode, onFinish, state.timeline, variant]);

  const backgroundAlertAtMs =
    snap.status === 'running' && config.mode !== 'stopwatch' && snap.remainingMs > 1500
      ? Math.round((nowMs + snap.remainingMs) / 1000) * 1000
      : null;

  useSmartWakeLock({
    autoWake: snap.status === 'running',
    manualLock: manualWake,
    backgroundAlertAtMs,
    alertTitle: 'Entreno',
    alertBody: 'Temporizador completado.',
  });

  const handleExitAttempt = () => {
    if (variant === 'warmup') { coach.stop(); onExit(); return; }
    if (snap.phaseIndex > 0 || snap.elapsedMs > 5000 || snap.amrapRounds > 0) setConfirmExit(true);
    else { coach.stop(); onExit(); }
  };

  useBackHandler(true, handleExitAttempt, 'workout-timer-exit');

  const togglePause = () => {
    unlockWorkoutAudio();
    const t = Date.now();
    setNowMs(t);
    setState((prev) => {
      if (prev.status === 'running') { coach.stop(); return pauseTimer(prev, t); }
      return resumeTimer(prev, t);
    });
  };

  const stepPhase = (delta: -1 | 1) => {
    coach.stop();
    firedCuesRef.current.clear();
    const t = Date.now();
    setNowMs(t);
    setState((prev) => stepTimerPhase(prev, delta, t));
  };

  const nextDisplay = resolveTimerNextDisplay(state.timeline, snap.phaseIndex);

  return (
    <div className="training-scope mx-auto flex min-h-[calc(100svh-5rem)] w-full max-w-xl flex-col justify-between gap-6 bg-transparent py-2">
      <header className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleExitAttempt}
          className="tr-press inline-flex min-h-12 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          <ArrowLeft size={14} /> Salir
        </button>
        <div className="flex items-center gap-1.5">
          <WorkoutVoicePopover
            prefs={coach.prefs}
            engineLabel={coach.engineLabel}
            onPreview={coach.preview} previewing={coach.previewing} previewProvider={coach.previewProvider}
            onUpdate={coach.updatePrefs}
          />
          <button
            type="button"
            onClick={() => setManualWake((v) => !v)}
            aria-pressed={manualWake}
            aria-label="Pantalla fija"
            title="Pantalla fija"
            className={`tr-press grid size-12 cursor-pointer place-items-center rounded-full text-[11px] font-medium transition-colors sm:flex sm:w-auto sm:gap-1 sm:px-3 ${
              manualWake ? 'bg-[var(--accent)] text-[var(--accent-ink)]' : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            <Sun size={14} />
            <span className="hidden sm:inline">Pantalla fija</span>
          </button>
        </div>
      </header>

      <div className="mx-auto flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-4 px-2 text-center [overflow-wrap:anywhere]">
        {(variant === 'warmup' || variant === 'mobility') && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-[var(--ink-soft)]">
            <span className="font-medium">
              {variant === 'warmup' ? `Calentamiento: ${title}` : title}
            </span>
            {variant === 'warmup' && onSkipToAction && (
              <button
                type="button"
                onClick={onSkipToAction}
                className="min-h-12 cursor-pointer font-medium text-[var(--ink-soft)] underline decoration-[var(--line)] underline-offset-2 hover:text-[var(--ink)]"
              >
                {skipToActionLabel || 'Ir a la rutina'}
              </button>
            )}
          </div>
        )}

        <WorkoutRingClock
          phase={snap.currentPhase}
          displayMs={config.mode === 'stopwatch' ? snap.elapsedMs : snap.remainingMs}
          progress={snap.progress}
          countdownTick={snap.countdownTick}
          paused={snap.status !== 'running'}
          onTapToggle={togglePause}
        />

        {snap.currentPhase.cue && (
          <p className="max-w-sm text-center text-sm leading-relaxed text-[var(--ink-soft)]">
            {snap.currentPhase.cue}
          </p>
        )}
        {nextDisplay && <p className="text-sm text-[var(--ink-soft)]">{nextDisplay}</p>}

        <WorkoutTimerExtras
          mode={config.mode}
          snap={snap}
          onAddAmrapRound={() => setState((prev) => incrementAmrapRound(prev))}
          onRecordLap={() => setState((prev) => recordStopwatchLap(prev, Date.now()))}
        />
      </div>

      {confirmExit && (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--bg-elevated)] px-4 py-3 text-xs">
          <span className="text-[var(--ink)]">
            {variant === 'mobility' ? '¿Salir de movilidad?' : '¿Salir de este temporizador?'}
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="quiet" onClick={() => setConfirmExit(false)}>Seguir</Button>
            <Button type="button" variant="primary" onClick={onExit}>Salir</Button>
          </div>
        </div>
      )}

      <footer className="flex items-center justify-center gap-6 pb-16 md:pb-2">
        <button
          type="button"
          aria-label="Anterior"
          disabled={config.mode === 'stopwatch' || snap.phaseIndex <= 0}
          onClick={() => stepPhase(-1)}
          className="grid size-12 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink)] disabled:opacity-35"
        >
          <SkipBack size={18} />
        </button>
        <Button
          type="button"
          variant="primary"
          aria-label={snap.status === 'running' ? 'Pausar' : 'Reanudar'}
          onClick={togglePause}
          className="grid size-16 place-items-center rounded-full p-0"
        >
          {snap.status === 'running' ? <Pause size={24} /> : <Play size={24} className="ml-0.5" />}
        </Button>
        <button
          type="button"
          aria-label="Siguiente"
          disabled={config.mode === 'stopwatch' || !snap.nextPhase}
          onClick={() => stepPhase(1)}
          className="grid size-12 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink)] disabled:opacity-35"
        >
          <SkipForward size={18} />
        </button>
      </footer>
    </div>
  );
}
