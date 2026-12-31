import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, SkipBack, SkipForward, Sun } from 'lucide-react';
import {
  createTimerState, incrementAmrapRound, pauseTimer, recordStopwatchLap,
  resolveTimerSnapshot, resumeTimer, stepTimerPhase,
  type TimerPhase, type TimerPresetConfig, type TimerState,
} from '@laifos/core';
import { Button } from '../../components/ui/Controls';
import { useBackHandler } from '../../lib/navigation-history';
import { unlockWorkoutAudio } from '../../lib/voice-engine/pcm-player';
import { blockPrompt } from '../../lib/voice-engine/live-comments';
import { useLiveComments } from './hooks/useLiveComments';
import { removeDraft } from './trainingDrafts';
import { useTimerCheckpoint } from './hooks/useTimerCheckpoint';
import { useTimerCues } from './hooks/useTimerCues';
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
  title, restored, startedAt, templateId, nextTemplate,
  config,
  variant = 'timer',
  skipToActionLabel,
  onSkipToAction,
  onFinish,
  onExit,
}: {
  title: string;
  templateId?: string;
  nextTemplate?: import('@laifos/core').WorkoutTemplate;
  restored?: TimerState;
  startedAt?: string;
  config: TimerPresetConfig;
  variant?: 'timer' | 'warmup' | 'mobility';
  skipToActionLabel?: string;
  onSkipToAction?: () => void;
  onFinish: (info: { startedAt: string; finishedAt: string; roundsDone: number }) => void;
  onExit: () => void;
}) {
  const coach = useWorkoutVoiceCoach();
  const startedAtRef = useRef(startedAt ?? new Date().toISOString());
  const [state, setState] = useState<TimerState>(() => restored ?? createTimerState(config));
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [manualWake, setManualWake] = useState(false);

  const finishedFiredRef = useRef(false);

  const resolved = resolveTimerSnapshot(state, nowMs);
  const snap = resolved.snapshot;
  const blocks = useMemo(() => state.timeline.map(phase =>
    phase.kind === 'work' || phase.kind === 'amrap' ? {
      ejercicio: phase.label === 'Trabajo' || phase.kind === 'amrap' ? title : phase.label,
      modo: config.mode, serie: phase.round, total: phase.totalRounds,
      ciclo: phase.cycle, segundos: phase.durationSec,
    } : undefined), [state.timeline, title, config.mode]);
  const plan = useMemo(() => blocks.flatMap(block => block ? [blockPrompt(block)] : []).filter(Boolean), [blocks]);
  const current = blocks[snap.phaseIndex];
  const comments = useLiveComments(coach, plan, current ?? blocks[snap.phaseIndex + 1],
    current ? snap.remainingMs : null, snap.status !== 'running');
  const firedCuesRef = useTimerCues(state, snap, coach, comments?.active);
  const saveCheckpoint = useTimerCheckpoint(state, title, startedAtRef.current, variant, templateId, nextTemplate);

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
      removeDraft(startedAtRef.current);
      if (variant !== 'warmup') coach.announceSessionDone();
      onFinish({ startedAt: startedAtRef.current, finishedAt: new Date().toISOString(), roundsDone: config.mode === 'amrap' ? snap.amrapRounds : snap.currentPhase.round });
      return;
    }
  }, [snap, coach, config.mode, onFinish, variant]);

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
    coach.stop();
    saveCheckpoint();
    onExit();
  };

  useBackHandler(true, handleExitAttempt, 'workout-timer-exit');

  const togglePause = () => {
    unlockWorkoutAudio();
    const t = Date.now();
    setNowMs(t);
    if (state.status === 'running') coach.stop();
    setState(prev => prev.status === 'running' ? pauseTimer(prev, t) : resumeTimer(prev, t));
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
          <ArrowLeft size={14} /> Pausar y salir
        </button>
        <div className="flex items-center gap-1.5">
          <WorkoutVoicePopover comments={comments}
            prefs={coach.prefs}
            engineLabel={coach.engineLabel}
            onPreview={coach.preview} previewing={coach.previewing} previewProvider={coach.previewProvider}
            onUpdate={coach.updatePrefs}
            onPreset={coach.applyPreset}
            onRepeat={coach.repeatLast}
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
        {title && (
          <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm text-[var(--ink-soft)]">
            <span className="font-medium">
              {variant === 'warmup' ? `Calentamiento: ${title}` : title}
            </span>
            {variant === 'warmup' && onSkipToAction && (
              <button
                type="button"
                onClick={() => { removeDraft(startedAtRef.current); onSkipToAction(); }}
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
          countdownTick={snap.countdownTick5 && snap.countdownTick5 <= Number(coach.prefs.countdown) ? snap.countdownTick5 : null}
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

      {variant === 'timer' && (
        <Button type="button" variant="quiet" onClick={() => {
          coach.stop();
          setState(prev => ({ ...prev, status: 'finished' }));
        }}>Terminar y guardar</Button>
      )}
      {restored && snap.status === 'paused' && (
        <p className="text-center text-sm text-[var(--ink-soft)]">En pausa. Pulsa reproducir para seguir.</p>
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
