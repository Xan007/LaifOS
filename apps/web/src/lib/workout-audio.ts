/** Procedural workout audio cues + optional Spanish SpeechSynthesis coach (0 MP3 assets). */

import { triggerHaptic } from './sound-haptics';

export type WorkoutAudioMode = 'voice' | 'beeps' | 'muted';

const AUDIO_MODE_KEY = 'laifos.training.audio';
let audioCtx: AudioContext | null = null;

interface WinAudio extends Window {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

export function loadWorkoutAudioMode(): WorkoutAudioMode {
  if (typeof window === 'undefined') return 'voice';
  try {
    const raw = window.localStorage.getItem(AUDIO_MODE_KEY);
    return raw === 'beeps' || raw === 'muted' || raw === 'voice' ? raw : 'voice';
  } catch {
    return 'voice';
  }
}

export function saveWorkoutAudioMode(mode: WorkoutAudioMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(AUDIO_MODE_KEY, mode);
  } catch { /* ignore */ }
}

export function nextWorkoutAudioMode(current: WorkoutAudioMode): WorkoutAudioMode {
  return current === 'voice' ? 'beeps' : current === 'beeps' ? 'muted' : 'voice';
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as WinAudio;
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!audioCtx || audioCtx.state === 'closed') audioCtx = new Ctor();
    if (audioCtx.state === 'suspended') void audioCtx.resume().catch(() => undefined);
    return audioCtx;
  } catch {
    return null;
  }
}

function tone(
  freq: number,
  dur: number,
  peak = 0.08,
  type: OscillatorType = 'sine',
  delay = 0,
  endFreq?: number,
): void {
  const ctx = getCtx();
  if (!ctx) return;
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function speakEs(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'es-ES';
    utter.rate = 1.05;
    const voices = synth.getVoices();
    const esVoice =
      voices.find((v) => v.lang.toLowerCase().startsWith('es-co')) ??
      voices.find((v) => v.lang.toLowerCase().startsWith('es-'));
    if (esVoice) utter.voice = esVoice;
    synth.speak(utter);
  } catch { /* ignore */ }
}

export function cueCountdown(mode: WorkoutAudioMode, sec: 3 | 2 | 1): void {
  if (mode === 'muted') return;
  tone(660, 0.09, 0.075, 'triangle');
  triggerHaptic('light');
  if (mode === 'voice' && sec === 3) speakEs('Tres');
}

export function cuePrepStart(mode: WorkoutAudioMode): void {
  if (mode === 'muted') return;
  tone(520, 0.14, 0.06, 'sine');
  triggerHaptic('light');
  if (mode === 'voice') speakEs('Prepárate');
}

export function cueWorkStart(mode: WorkoutAudioMode, label?: string): void {
  if (mode === 'muted') return;
  tone(880, 0.12, 0.09, 'triangle', 0);
  tone(1175, 0.18, 0.09, 'triangle', 0.11);
  triggerHaptic('medium');
  if (mode === 'voice') speakEs(label && label !== 'Trabajo' ? label : 'Empieza');
}

export function cueRestStart(mode: WorkoutAudioMode): void {
  if (mode === 'muted') return;
  tone(520, 0.22, 0.075, 'sine', 0, 390);
  triggerHaptic('light');
  if (mode === 'voice') speakEs('Descansa');
}

export function cueEmomWarning(mode: WorkoutAudioMode, nextLabel?: string): void {
  if (mode === 'muted') return;
  tone(740, 0.07, 0.055, 'sine', 0);
  tone(740, 0.07, 0.055, 'sine', 0.1);
  if (mode === 'voice') {
    speakEs(nextLabel ? `Diez segundos, siguiente: ${nextLabel}` : 'Diez segundos');
  }
}

export function cueSessionDone(mode: WorkoutAudioMode): void {
  if (mode === 'muted') return;
  tone(440, 0.25, 0.07, 'sine', 0);
  tone(554, 0.28, 0.065, 'sine', 0.09);
  tone(659, 0.36, 0.06, 'sine', 0.18);
  triggerHaptic('medium');
  window.setTimeout(() => triggerHaptic('medium'), 180);
  if (mode === 'voice') speakEs('Sesión terminada');
}
