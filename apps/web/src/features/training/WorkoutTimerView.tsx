import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Flag, Pause, Play, SkipBack, SkipForward, Sun, Volume2, VolumeX } from 'lucide-react';
import {
  createTimerState, incrementAmrapRound, pauseTimer, recordStopwatchLap,
  resolveTimerSnapshot, resumeTimer, stepTimerPhase,
  type TimerPresetConfig, type TimerState,
} from '@laifos/core';
import NumberFlow from '@number-flow/react';
import { Button } from '../../components/ui/Controls';
import { useBackHandler } from '../../lib/navigation-history';
import {
  cueCountdown, cueEmomWarning, cuePrepStart, cueRestStart, cueSessionDone, cueWorkStart,
  loadWorkoutAudioMode, nextWorkoutAudioMode, saveWorkoutAudioMode, type WorkoutAudioMode,
} from '../../lib/workout-audio';
import { useSmartWakeLock } from './hooks/useSmartWakeLock';
import { formatTimerClock, WorkoutRingClock } from './WorkoutRingClock';

export function WorkoutTimerView({
  title,
  config,
  onFinish,
  onExit,
}: {
  title: string;
  config: TimerPresetConfig;
  onFinish: (info: { startedAt: string; finishedAt: string; roundsDone: number }) => void;
  onExit: () => void;
}) {
  const startedAtRef = useRef(new Date().toISOString());
  const [state, setState] = useState<TimerState>(() => createTimerState(config, Date.now(), true));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [audioMode, setAudioMode] = useState<WorkoutAudioMode>(() => loadWorkoutAudioMode());
  const [manualWake, setManualWake] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);

  const lastCueRef = useRef<string>('');
  const finishedFiredRef = useRef(false);

  const resolved = resolveTimerSnapshot(state, nowMs);
  const snap = resolved.snapshot;

  useEffect(() => {
    if (resolved.state !== state) {
      setState(resolved.state);
    }
  }, [resolved.state, state]);

  useEffect(() => {
    if (snap.status !== 'running') return;
    let rafId = 0;
    const tick = () => {
      setNowMs(Date.now());
      rafId = window.requestAnimationFrame(tick);
    };
    const interval = window.setInterval(() => setNowMs(Date.now()), 120);
    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearInterval(interval);
    };
  }, [snap.status]);

  // Trigger audio/voice cues on phase transitions and 3-2-1 countdown.
  useEffect(() => {
    if (snap.status === 'finished' && !finishedFiredRef.current) {
      finishedFiredRef.current = true;
      cueSessionDone(audioMode);
      onFinish({
        startedAt: startedAtRef.current,
        finishedAt: new Date().toISOString(),
        roundsDone: config.mode === 'amrap' ? snap.amrapRounds : snap.currentPhase.round,
      });
      return;
    }
    if (snap.status !== 'running') return;

    const phaseKey = `phase:${snap.phaseIndex}`;
    if (lastCueRef.current !== phaseKey && snap.elapsedMs < 900) {
      lastCueRef.current = phaseKey;
      if (snap.currentPhase.kind === 'prep') cuePrepStart(audioMode);
      else if (snap.currentPhase.kind === 'rest' || snap.currentPhase.kind === 'cycle_rest') cueRestStart(audioMode);
      else if (snap.currentPhase.kind === 'work' || snap.currentPhase.kind === 'amrap') cueWorkStart(audioMode, snap.currentPhase.label);
    }

    if (snap.emomTenSecWarn) {
      const warnKey = `warn:${snap.phaseIndex}`;
      if (lastCueRef.current !== warnKey) {
        lastCueRef.current = warnKey;
        cueEmomWarning(audioMode, snap.nextPhase?.label);
      }
    }

    if (snap.countdownTick) {
      const tickKey = `tick:${snap.phaseIndex}:${snap.countdownTick}`;
      if (lastCueRef.current !== tickKey) {
        lastCueRef.current = tickKey;
        cueCountdown(audioMode, snap.countdownTick);
      }
    }
  }, [snap, audioMode, config.mode, onFinish]);

  const backgroundAlertAtMs =
    snap.status === 'running' && config.mode !== 'stopwatch' && snap.remainingMs > 1500
      ? nowMs + snap.remainingMs
      : null;

  useSmartWakeLock({
    autoWake: snap.status === 'running',
    manualLock: manualWake,
    backgroundAlertAtMs,
    alertTitle: title,
    alertBody: snap.nextPhase ? `Siguiente: ${snap.nextPhase.label}` : 'Temporizador completado.',
  });

  const handleExitAttempt = () => {
    if (snap.phaseIndex > 0 || snap.elapsedMs > 5000 || snap.amrapRounds > 0) {
      setConfirmExit(true);
    } else {
      onExit();
    }
  };

  useBackHandler(true, handleExitAttempt, 'workout-timer-exit');

  const toggleAudio = () => {
    const next = nextWorkoutAudioMode(audioMode);
    setAudioMode(next);
    saveWorkoutAudioMode(next);
  };

  const togglePause = () => {
    const t = Date.now();
    setNowMs(t);
    setState((prev) => (prev.status === 'running' ? pauseTimer(prev, t) : resumeTimer(prev, t)));
  };

  const phaseBg =
    snap.currentPhase.kind === 'prep'
      ? 'bg-[oklch(0.72_0.11_74_/_0.07)]'
      : snap.currentPhase.kind === 'rest' || snap.currentPhase.kind === 'cycle_rest'
        ? 'bg-transparent'
        : 'bg-[oklch(0.72_0.09_var(--hue-b,18)_/_0.06)]';

  const audioLabel = audioMode === 'voice' ? 'Voz' : audioMode === 'beeps' ? 'Pitidos' : 'Silencio';

  return (
    <div
      className={`training-scope mx-auto flex min-h-[calc(100svh-5rem)] w-full max-w-xl flex-col justify-between gap-6 py-2 transition-colors duration-300 ${phaseBg}`}
    >
      {/* Minimal header */}
      <header className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={handleExitAttempt}
          className="tr-press inline-flex min-h-9 cursor-pointer items-center gap-1 whitespace-nowrap rounded-full px-2 text-xs text-[var(--ink-soft)] hover:text-[var(--ink)]"
        >
          <ArrowLeft size={14} /> Salir
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={toggleAudio}
            aria-label={audioLabel}
            className="tr-press inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-3 text-[11px] font-medium text-[var(--ink-soft)] hover:text-[var(--ink)]"
          >
            {audioMode === 'muted' ? <VolumeX size={14} /> : <Volume2 size={14} />}
            <span>{audioLabel}</span>
          </button>
          <button
            type="button"
            onClick={() => setManualWake((v) => !v)}
            aria-pressed={manualWake}
            aria-label="Pantalla fija"
            title="Pantalla fija"
            className={`tr-press grid size-9 cursor-pointer place-items-center rounded-full text-[11px] font-medium transition-colors sm:flex sm:w-auto sm:gap-1 sm:px-3 ${
              manualWake
                ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                : 'bg-[var(--bg-inset)] text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            <Sun size={14} />
            <span className="hidden sm:inline">Pantalla fija</span>
          </button>
        </div>
      </header>

      {/* Center clock */}
      <div className="flex flex-1 flex-col items-center justify-center gap-5">
        <WorkoutRingClock
          phase={snap.currentPhase}
          displayMs={config.mode === 'stopwatch' ? snap.elapsedMs : snap.remainingMs}
          progress={snap.progress}
          countdownTick={snap.countdownTick}
          paused={snap.status !== 'running'}
          onTapToggle={togglePause}
        />

        {snap.nextPhase && (
          <p className="text-sm text-[var(--ink-soft)]">Siguiente: {snap.nextPhase.label}</p>
        )}

        {config.mode === 'amrap' && (
          <div className="flex flex-col items-center gap-2 pt-2">
            <span className="text-3xl font-semibold tabular-nums text-[var(--ink)]">
              <NumberFlow value={snap.amrapRounds} />
            </span>
            <Button
              type="button"
              variant="primary"
              onClick={() => setState((prev) => incrementAmrapRound(prev))}
              className="min-h-12 rounded-full px-7 text-sm font-medium"
            >
              +1 ronda
            </Button>
          </div>
        )}

        {config.mode === 'stopwatch' && (
          <div className="flex w-full max-w-xs flex-col items-center gap-3">
            <Button
              type="button"
              variant="quiet"
              onClick={() => setState((prev) => recordStopwatchLap(prev, Date.now()))}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-5 text-sm text-[var(--ink)]"
            >
              <Flag size={14} /> Parcial
            </Button>
            {snap.lapsMs.length > 0 && (
              <ul className="max-h-36 w-full divide-y divide-[var(--line)] overflow-y-auto text-xs">
                {snap.lapsMs.map((lap, i) => (
                  <li key={i} className="flex justify-between py-1.5 text-[var(--ink-soft)]">
                    <span>Parcial {i + 1}</span>
                    <span className="tabular-nums text-[var(--ink)]">{formatTimerClock(lap, true)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Confirm exit inline strip */}
      {confirmExit && (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--bg-elevated)] px-4 py-3 text-xs">
          <span className="text-[var(--ink)]">¿Salir de este temporizador?</span>
          <div className="flex gap-2">
            <Button type="button" variant="quiet" onClick={() => setConfirmExit(false)}>
              Seguir
            </Button>
            <Button type="button" variant="primary" onClick={onExit}>
              Salir
            </Button>
          </div>
        </div>
      )}

      {/* Large tactile footer controls */}
      <footer className="flex items-center justify-center gap-6 pb-16 md:pb-2">
        <button
          type="button"
          aria-label="Anterior"
          disabled={config.mode === 'stopwatch' || snap.phaseIndex <= 0}
          onClick={() => {
            const t = Date.now();
            setNowMs(t);
            setState((prev) => stepTimerPhase(prev, -1, t));
          }}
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
          onClick={() => {
            const t = Date.now();
            setNowMs(t);
            setState((prev) => stepTimerPhase(prev, 1, t));
          }}
          className="grid size-12 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink)] disabled:opacity-35"
        >
          <SkipForward size={18} />
        </button>
      </footer>
    </div>
  );
}
