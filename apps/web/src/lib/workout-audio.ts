/** Recorded workout audio cues + preferences + shared AudioContext. */

import {
  DEFAULT_WORKOUT_VOICE_PREFS,
  normalizeWorkoutVoicePrefs,
  type WorkoutAudioMode,
  type WorkoutVoicePrefs,
  type WorkoutSoundTheme,
  type WorkoutSound,
} from '@laifos/core';
import { triggerHaptic } from './sound-haptics';
import { getSharedAudioContext } from './voice-engine/pcm-player';

export type { WorkoutAudioMode, WorkoutVoicePrefs };

const AUDIO_MODE_KEY = 'laifos.training.audio';
const VOICE_PREFS_KEY = 'laifos.training.voice-prefs.v1';

export function loadWorkoutVoicePrefs(): WorkoutVoicePrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_WORKOUT_VOICE_PREFS };
  try {
    const rawPrefs = window.localStorage.getItem(VOICE_PREFS_KEY);
    if (rawPrefs) {
      return normalizeWorkoutVoicePrefs(JSON.parse(rawPrefs));
    }
    const legacyMode = window.localStorage.getItem(AUDIO_MODE_KEY);
    if (legacyMode === 'beeps' || legacyMode === 'muted' || legacyMode === 'voice') {
      return { ...DEFAULT_WORKOUT_VOICE_PREFS, mode: legacyMode };
    }
  } catch {
    // ignore storage errors
  }
  return { ...DEFAULT_WORKOUT_VOICE_PREFS };
}

export function saveWorkoutVoicePrefs(prefs: WorkoutVoicePrefs): void {
  if (typeof window === 'undefined') return;
  try {
    const normalized = normalizeWorkoutVoicePrefs(prefs);
    window.localStorage.setItem(VOICE_PREFS_KEY, JSON.stringify(normalized));
    window.localStorage.setItem(AUDIO_MODE_KEY, normalized.mode);
  } catch {
    // ignore storage errors
  }
}

export function loadWorkoutAudioMode(): WorkoutAudioMode {
  return loadWorkoutVoicePrefs().mode;
}

export function saveWorkoutAudioMode(mode: WorkoutAudioMode): void {
  saveWorkoutVoicePrefs({ ...loadWorkoutVoicePrefs(), mode });
}

export function nextWorkoutAudioMode(current: WorkoutAudioMode): WorkoutAudioMode {
  return current === 'voice' ? 'beeps' : current === 'beeps' ? 'muted' : 'voice';
}

export type { WorkoutSound };

type Sample = WorkoutSoundTheme | 'tick' | 'tock' | 'stopwatch' | 'alarm';
type Hit = [sample: Sample, delay: number, duration: number, gain: number];

export function workoutHits(sound: WorkoutSound, value: number, prefs: WorkoutVoicePrefs, seconds = 0, preview = false): Hit[] {
  if (sound === 'tick') {
    const volume = .28 + Math.min(1, Math.max(0, value)) * .32;
    const pulse = (sec: number, delay: number): Hit =>
      [prefs.tickSound === 'stopwatch' ? 'stopwatch' : sec % 2 ? 'tock' : 'tick', delay, .12, volume];
    return preview ? [pulse(0, 0), pulse(1, 1), pulse(2, 2)] : [pulse(seconds, 0)];
  }
  const override = prefs.soundOverrides[sound];
  const signal = override ?? prefs.soundTheme;
  const duration = signal === 'bell' ? .94 : signal === 'whistle' ? .46 : .14;
  if (sound === 'confirm') return [[override ?? 'stopwatch', 0, .09, .38]];
  if (sound === 'prep') return [[override ?? 'stopwatch', 0, .1, .58]];
  if (sound === 'count') return [[override ?? 'beep', 0, .065, value === 1 ? .54 : .41]];
  if (sound === 'middle') return [[override ?? 'beep', 0, .13, .4]];
  if (sound === 'warning') return [[override ?? 'beep', 0, .12, .36], [override ?? 'beep', .19, .12, .36]];
  if (sound === 'start') return [[signal, 0, duration, .69]];
  if (sound === 'rest') return [[signal, 0, .24, .52], [signal, .29, duration * .68, .52]];
  if (signal === 'beep') return [['alarm', 0, .48, .58]];
  return [[signal, 0, .31, .49], [signal, .36, .31, .49], [signal, .72, duration, .58]];
}

const samples = new Map<string, Promise<AudioBuffer>>();
const active = new Set<AudioBufferSourceNode>();
const previews = new Set<AudioBufferSourceNode>();
let generation = 0;
let previewGeneration = 0;

function loadSample(ctx: AudioContext, sample: Sample) {
  const path = import.meta.env.BASE_URL + 'workout/' + sample + '.wav';
  const hit = samples.get(path);
  if (hit) return hit;
  const pending = fetch(path, { credentials: 'omit', redirect: 'error' })
    .then(response => {
      if (!response.ok) throw new Error('Missing workout recording');
      return response.arrayBuffer();
    })
    .then(bytes => ctx.decodeAudioData(bytes))
    .catch(error => { samples.delete(path); throw error; });
  samples.set(path, pending);
  return pending;
}

export function warmWorkoutSounds(prefs: WorkoutVoicePrefs) {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  const sounds = new Set<Sample>(['beep', 'stopwatch', prefs.soundTheme, ...Object.values(prefs.soundOverrides)]);
  if ((prefs.soundOverrides.done ?? prefs.soundTheme) === 'beep') sounds.add('alarm');
  if (prefs.tickMode !== 'off' && prefs.tickSound === 'clock') {
    sounds.add('tick');
    sounds.add('tock');
  }
  void Promise.allSettled([...sounds].map(sample => loadSample(ctx, sample)));
}

export function stopWorkoutSounds(previewOnly = false) {
  previewGeneration++;
  if (!previewOnly) generation++;
  for (const node of previewOnly ? previews : active) {
    node.stop();
    node.disconnect();
    active.delete(node);
  }
  previews.clear();
}

export async function playWorkoutSound(sound: WorkoutSound, value = .5, preview?: WorkoutVoicePrefs, seconds = 0) {
  const prefs = preview ?? loadWorkoutVoicePrefs();
  if (!prefs.volume || (!preview && prefs.mode === 'muted')) return false;
  if (!preview && sound === 'confirm' && (prefs.minimal || (prefs.mode === 'voice' && !prefs.countdownBeeps))) return false;
  if (!preview && sound !== 'confirm' && sound !== 'tick' && sound !== 'warning') {
    triggerHaptic(sound === 'start' || sound === 'done' ? 'medium' : 'light');
  }
  const ctx = getSharedAudioContext();
  if (!ctx) return false;
  stopWorkoutSounds(true);
  const token = preview ? previewGeneration : ++generation;
  const hits = workoutHits(sound, value, prefs, seconds, Boolean(preview));
  const requested = performance.now();
  try {
    const clips = await Promise.all(hits.map(([sample]) => loadSample(ctx, sample)));
    if (token !== (preview ? previewGeneration : generation)) return true;
    if (!preview && performance.now() - requested > 300) return false;
    const start = ctx.currentTime;
    hits.forEach(([, delay, duration, peak], i) => {
      const node = ctx.createBufferSource();
      node.buffer = clips[i]!;
      const gain = ctx.createGain();
      const now = start + delay;
      gain.gain.setValueAtTime(peak * prefs.volume, now);
      gain.gain.setValueAtTime(peak * prefs.volume, now + duration * .65);
      gain.gain.linearRampToValueAtTime(0, now + duration);
      node.connect(gain);
      gain.connect(ctx.destination);
      active.add(node);
      if (preview) previews.add(node);
      node.onended = () => {
        active.delete(node);
        previews.delete(node);
        node.disconnect();
        gain.disconnect();
      };
      node.start(now, 0, duration);
    });
    return true;
  } catch {
    return false;
  }
}

export const playCountdownTone = (sec: 5 | 4 | 3 | 2 | 1) => playWorkoutSound('count', sec);
export const playPrepTone = () => playWorkoutSound('prep');
export const playWorkStartTone = () => playWorkoutSound('start');
export const playRestStartTone = () => playWorkoutSound('rest');
export const playHalfwayTone = () => playWorkoutSound('middle');
export const playTenSecTone = () => playWorkoutSound('warning');
export const playClockTickTone = (intensity = .5, seconds = 0) => playWorkoutSound('tick', intensity, undefined, seconds);
export const playSessionDoneTone = () => playWorkoutSound('done');
