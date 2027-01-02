import { cancelVoicePrep } from '../../../lib/voice-engine/voice-prep-manager';
import { useLayoutEffect, useEffect, useRef, useState } from 'react';
import {
  COUNTDOWN,
  WORKOUT_CUES as cues,
  effectiveWorkoutVoicePrefs,
  workoutCueList,
  formatSpokenDuration,
  formatSpokenExerciseIntro,
  formatSpokenRestStart,
  normalizeWorkoutVoicePrefs,
  resolveCheerLines,
  resolveSecondTick,
  applyWorkoutCoachPreset,
  pickCheerIndex,
  type WorkoutCoachPreset,
  type WorkoutVoicePrefs,
} from '@laifos/core';
import { resolveVoiceWorkerBase } from '../../../lib/voice-engine/providers';
import { createWorkoutVoiceRuntime, type WorkoutVoiceRuntime } from '../../../lib/voice-engine/workout-voice-runtime';
import {
  loadWorkoutVoicePrefs,
  playClockTickTone,
  playCountdownTone,
  playHalfwayTone,
  playPrepTone,
  playRestStartTone,
  playSessionDoneTone,
  playTenSecTone,
  playWorkStartTone,
  playWorkoutSound,
  saveWorkoutVoicePrefs,
  stopWorkoutSounds,
  warmWorkoutSounds,
} from '../../../lib/workout-audio';
import { unlockWorkoutAudio } from '../../../lib/voice-engine/pcm-player';
import { flushVoiceDucking } from '../../../lib/voice-engine/audio-ducking';
import { useOptionalVaultVoiceConfig } from '../../vault/VaultVoiceContext';

type Tick = 1 | 2 | 3 | 4 | 5;
type FixedCue = typeof cues[keyof typeof cues] | typeof COUNTDOWN[number];
export type WorkoutVoiceCoachApi = ReturnType<typeof useWorkoutVoiceCoach>;

export interface RestStartVoiceInfo {
  restSeconds?: number;
  nextName?: string;
  nextTarget?: number;
  nextMode?: 'reps' | 'hold';
  isLastSet?: boolean;
}

function formatHybridRestDetail(info: RestStartVoiceInfo, includeName: boolean): string | undefined {
  const parts: string[] = [];
  const dur = info.restSeconds && info.restSeconds >= 5 ? formatSpokenDuration(info.restSeconds) : '';
  if (dur) parts.push(`${dur.charAt(0).toUpperCase()}${dur.slice(1)}.`);
  const intro = includeName ? formatSpokenExerciseIntro(info.nextName, info.nextTarget, info.nextMode) : '';
  if (intro) {
    parts.push(info.isLastSet ? `Última serie: ${intro}.` : `Siguiente: ${intro}.`);
  } else if (info.isLastSet) {
    parts.push('Última serie.');
  }
  return parts.length > 0 ? parts.join(' ') : undefined;
}

export function useWorkoutVoiceCoach(locked = false) {
  const vault = useOptionalVaultVoiceConfig();
  const voice = locked ? undefined : vault?.voiceSettings;
  const key = locked ? undefined : vault?.geminiApiKey;
  const keys = locked ? undefined : vault?.geminiApiKeys;
  const [saved, setSaved] = useState(loadWorkoutVoicePrefs);
  const prefs = effectiveWorkoutVoicePrefs(saved);
  const [engineLabel, setEngine] = useState('Voz del sistema');
  const runtime = useRef<WorkoutVoiceRuntime | null>(null);
  const previewId = useRef(0);
  const [previewing, setPreviewing] = useState(false);
  function stop() {
    previewId.current++;
    setPreviewing(false);
    cancelVoicePrep();
    stopWorkoutSounds();
    runtime.current?.stop();
    flushVoiceDucking();
  }
  const finishing = useRef(false);
  const commenting = useRef(false);
  const lastSignal = useRef(-Infinity);
  const recentCheers = useRef<number[]>([]);
  const lastSpoken = useRef<{ line: string; opts: Parameters<WorkoutVoiceRuntime['speak']>[1] } | null>(null);
  const fallbackTone = useRef<() => void>(playPrepTone);
  const current = useRef(prefs);
  current.current = prefs;

  useEffect(() => {
    if (saved.mode === 'muted' || !saved.volume) return;
    warmWorkoutSounds(saved);
  }, [saved]);

  useLayoutEffect(() => {
    finishing.current = false;
    setPreviewing(false);
    const rt = createWorkoutVoiceRuntime({
      voiceSettings: voice,
      geminiApiKey: key,
      geminiApiKeys: keys,
      workerBase: resolveVoiceWorkerBase({ voiceWorkerUrl: voice?.workerUrl }),
      onActiveEngineChange: setEngine,
      onUnavailable: () => {
        const p = current.current;
        if (p.mode === 'voice' && p.volume && !p.countdownBeeps) fallbackTone.current();
      },
    });
    runtime.current = rt;
    if (current.current.mode === 'voice' && current.current.volume) {
      const cuesToPrepare = workoutCueList(current.current);
      // Warm existing cache immediately and quietly prefetch any missing cues with the #1 provider.
      void rt.warmCache(cuesToPrepare).then(() => {
        if (runtime.current === rt) rt.prefetch(cuesToPrepare);
      });
    }
    setEngine(rt.getEngineLabel());
    return () => {
      if (!finishing.current) stopWorkoutSounds();
      previewId.current++;
      rt.dispose(finishing.current);
      runtime.current = null;
    };
  }, [voice, key, keys]);

  function updatePrefs(patch: Partial<WorkoutVoicePrefs>) {
    const next = normalizeWorkoutVoicePrefs({ ...saved, ...patch });
    if (!next.volume || patch.mode || patch.minimal !== undefined || patch.countdown !== undefined) {
      stop();
    }
    current.current = effectiveWorkoutVoicePrefs(next);
    if (next.mode === 'voice' && (patch.mode || patch.minimal !== undefined || patch.countdown !== undefined)) {
      const cuesToPrepare = workoutCueList(next);
      const rt = runtime.current;
      if (rt) {
        void rt.warmCache(cuesToPrepare).then(() => {
          if (runtime.current === rt) rt.prefetch(cuesToPrepare);
        });
      }
    }
    saveWorkoutVoicePrefs(next);
    setSaved(next);
  }

  function signal(
    line: FixedCue,
    tone: () => void,
    opts?: { full?: string; detail?: string; interruptDetail?: boolean; priority?: 'critical' | 'normal' },
  ) {
    const p = current.current;
    if (!p.volume || p.mode === 'muted') return;
    lastSignal.current = performance.now();
    if (commenting.current) runtime.current?.interrupt();
    commenting.current = false;
    fallbackTone.current = tone;
    if (p.mode === 'beeps' || p.countdownBeeps) tone();
    if (p.mode !== 'voice') return;
    const rt = runtime.current;
    const useFullCloudSentence = Boolean(
      p.announceExerciseNames && opts?.full && rt && rt.getPrimaryProvider() !== 'device',
    );
    const spokenLine = useFullCloudSentence ? opts!.full! : line;
    const speakOpts = {
      priority: opts?.priority ?? 'normal',
      volume: p.volume,
      allowCloudDynamic: useFullCloudSentence,
      deviceText: p.announceExerciseNames ? opts?.full : undefined,
      // Only split onto the local detail channel when cloud dynamic speech isn't active.
      detailText: useFullCloudSentence ? undefined : (p.announceExerciseNames ? opts?.detail : undefined),
      interruptDetail: opts?.interruptDetail ?? true,
    } as const;
    // Only informative cues are worth repeating, not countdown digits.
    if (opts?.full || line === cues.rest || line === cues.start) lastSpoken.current = { line: spokenLine, opts: speakOpts };
    void rt?.speak(spokenLine, speakOpts);
  }

  function announceExerciseChange(name?: string, target?: number, mode?: 'reps' | 'hold') {
    if (!current.current.transitions) return;
    const intro = formatSpokenExerciseIntro(name, target, mode);
    signal(cues.change, playPrepTone, intro ? { full: `Siguiente: ${intro}.`, detail: `${intro}.` } : undefined);
  }

  return {
    prefs,
    engineLabel,
    updatePrefs,
    applyPreset(preset: WorkoutCoachPreset) {
      updatePrefs(applyWorkoutCoachPreset(saved, preset));
    },
    repeatLast() {
      const last = lastSpoken.current;
      const p = current.current;
      if (!last || !p.volume || p.mode !== 'voice') return;
      unlockWorkoutAudio();
      void runtime.current?.speak(last.line, { ...last.opts, priority: 'critical', volume: p.volume });
    },
    announceExerciseChange,
    previewing,
    previewProvider: runtime.current?.getPrimaryProvider(),
    preview() {
      if (previewing) return stop();
      const p = current.current;
      if (p.mode === 'muted') return;
      unlockWorkoutAudio();
      if (p.mode === 'beeps') {
        void playWorkoutSound('start', 1, p);
        return;
      }
      const rt = runtime.current;
      if (!rt) {
        void playWorkoutSound('start', 1, p);
        return;
      }
      const id = ++previewId.current;
      setPreviewing(true);
      void rt.previewVoice('Tres, dos, uno.').then((res) => {
        if (id !== previewId.current) return;
        setPreviewing(false);
        if (!res.ok && current.current.volume && current.current.mode === 'voice') void playWorkoutSound('start', 1, current.current);
      });
    },
    stop,
    announcePrep(name?: string, target?: number, mode?: 'reps' | 'hold') {
      const p = current.current;
      if (!p.transitions || !p.volume || p.mode === 'muted') return;
      const resolvedMode = mode ?? (target ? 'hold' : undefined);
      const intro = formatSpokenExerciseIntro(name, target, resolvedMode);
      signal(cues.prep, playPrepTone, intro ? { full: `Prepárate: ${intro}.`, detail: `${intro}.` } : undefined);
    },
    announceWorkStart(name?: string, target?: number, mode?: 'reps' | 'hold') {
      if (!current.current.transitions) return;
      const intro = formatSpokenExerciseIntro(name, target, mode ?? 'hold');
      signal(cues.start, playWorkStartTone, intro ? { full: 'Empieza: ' + intro + '.', detail: intro + '.' } : undefined);
    },
    announceHalfway() {
      if (current.current.halfway) signal(cues.halfway, playHalfwayTone, { interruptDetail: false });
    },
    announceTenSeconds() {
      if (current.current.tenSecWarning) signal(cues.ten, playTenSecTone, { interruptDetail: false });
    },
    prepareComments(lines: string[], signal: AbortSignal) {
      runtime.current?.prepareComments(lines, signal);
    },
    announceComment(line: string, cloud: boolean) {
      const p = current.current;
      if (!p.volume || p.minimal || p.mode !== 'voice' || previewing) return;
      lastSignal.current = performance.now();
      commenting.current = true;
      fallbackTone.current = () => {};
      void runtime.current?.speak(line, { preparedComment: true, localOnly: !cloud, priority: 'ambient', volume: p.volume });
    },
    announceCheer() {
      const p = current.current;
      if (!p.cheers || p.minimal || !p.volume || p.mode !== 'voice') return;
      const pool = resolveCheerLines(voice);
      if (!pool.length) return;
      const idx = pickCheerIndex(pool, recentCheers.current);
      const line = pool[idx];
      if (!line) return;
      lastSignal.current = performance.now();
      void runtime.current?.speak(line, {
        priority: 'ambient',
        cueSlot: `cheer:${idx}`,
        interruptDetail: false,
        volume: p.volume,
      });
    },
    announceTimeCheckpoint(seconds: number) {
      const p = current.current;
      if (!p.halfway && !p.tenSecWarning) return;
      if (seconds === 30) signal(cues.thirty, playHalfwayTone, { interruptDetail: false });
      if (seconds === 15 && p.restWarnings) signal(cues.fifteen, playHalfwayTone, { interruptDetail: false });
    },
    announceRestWarning(name?: string) {
      const p = current.current;
      if (!p.restWarnings) return;
      const short = formatSpokenExerciseIntro(name);
      signal(cues.change, playPrepTone, short ? { full: `Siguiente: ${short}.`, detail: `Siguiente: ${short}.` } : undefined);
    },
    announceCountdown(sec: Tick) {
      const count = current.current.countdown;
      if (count !== 'off' && sec <= Number(count)) {
        signal(COUNTDOWN[sec - 1]!, () => playCountdownTone(sec), { interruptDetail: false, priority: 'critical' });
      }
    },
    announceSecondTick(secRemaining: number, totalSec: number) {
      const p = current.current;
      if (!p.volume || p.mode === 'muted') return;
      const tick = resolveSecondTick(p, secRemaining, totalSec);
      if (tick.play && performance.now() - lastSignal.current > 450) playClockTickTone(tick.intensity, secRemaining);
    },
    announceRestStart(info?: RestStartVoiceInfo) {
      const p = current.current;
      if (!p.restWarnings) return;
      if (!info || (!info.restSeconds && !info.nextName && !info.isLastSet)) {
        signal(cues.rest, playRestStartTone);
        return;
      }
      const full = formatSpokenRestStart({ ...info, includeName: p.announceExerciseNames });
      const detail = formatHybridRestDetail(info, p.announceExerciseNames);
      signal(cues.rest, playRestStartTone, { full, detail });
    },
    announceRestEnd(last = false) {
      if (current.current.restWarnings) signal(last ? cues.last : cues.start, playWorkStartTone);
    },
    announceSessionDone() {
      if (current.current.minimal) return;
      finishing.current = true;
      signal(cues.done, playSessionDoneTone, { priority: 'critical' });
    },
  };
}
