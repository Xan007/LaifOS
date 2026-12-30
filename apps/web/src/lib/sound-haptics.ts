/** Lightweight biophilic Web Audio + haptics engine (0 external audio assets). */

const KEY = 'laifos.ui.sound';
const EVT = 'laifos:sound-pref';
let cachedCtx: AudioContext | null = null;

interface HapticsPlugin {
  impact?: (o: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
  selectionChanged?: () => Promise<void>;
}
interface WinAudio extends Window {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
  Capacitor?: { Plugins?: { Haptics?: HapticsPlugin } };
}

export function isSoundEnabled(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.localStorage.getItem(KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

export function setSoundEnabled(enabled: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(KEY, enabled ? '1' : '0');
    window.dispatchEvent(new CustomEvent(EVT, { detail: enabled }));
  } catch { /* ignore */ }
}

export function subscribeSoundEnabled(fn: () => void): () => void {
  if (typeof window === 'undefined') return () => undefined;
  window.addEventListener(EVT, fn);
  window.addEventListener('storage', fn);
  return () => {
    window.removeEventListener(EVT, fn);
    window.removeEventListener('storage', fn);
  };
}

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined' || !isSoundEnabled()) return null;
  const w = window as unknown as WinAudio;
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    let ctx = cachedCtx;
    if (!ctx || ctx.state === 'closed') {
      ctx = new Ctor();
      cachedCtx = ctx;
    }
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    return ctx;
  } catch {
    return null;
  }
}

const jitter = (base: number, pct = 0.04) => base * (1 + (Math.random() * 2 - 1) * pct);

function tone(
  ctx: AudioContext,
  freq: number,
  dur: number,
  peak: number,
  type: OscillatorType = 'sine',
  delay = 0,
  endFreq?: number,
): void {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + dur);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peak, now + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.015);
}

export function playLeafPickup(): void {
  const ctx = getCtx();
  if (ctx) tone(ctx, jitter(390), 0.07, 0.045, 'triangle', 0, jitter(520));
}

export function playBranchMagnet(): void {
  const ctx = getCtx();
  if (ctx) tone(ctx, jitter(620, 0.03), 0.045, 0.028, 'sine', 0, jitter(740, 0.03));
}

export function playLeafPlant(kind: 'full' | 'minimal'): void {
  const ctx = getCtx();
  if (!ctx) return;
  const root = jitter(kind === 'full' ? 440 : 392);
  tone(ctx, root, 0.16, 0.055, 'sine', 0, root * 1.03);
  tone(ctx, root * 1.25, 0.19, 0.042, 'triangle', 0.045);
  tone(ctx, root * 1.5, 0.24, 0.032, 'sine', 0.095);
}

export function playCheckSoft(): void {
  const ctx = getCtx();
  if (ctx) tone(ctx, jitter(510, 0.03), 0.06, 0.036, 'triangle', 0, jitter(660, 0.03));
}

export function playWheelTick(progress: number): void {
  const ctx = getCtx();
  if (!ctx) return;
  const clamped = Math.max(0, Math.min(1, progress));
  const freq = jitter(280 + clamped * 280, 0.02);
  tone(ctx, freq, 0.022, 0.034, 'triangle', 0, freq * 1.15);
}

export function playWheelLand(lucky = false): void {
  const ctx = getCtx();
  if (!ctx) return;
  const root = jitter(440, 0.02);
  tone(ctx, root, 0.15, 0.052, 'sine', 0);
  tone(ctx, root * 1.259, 0.18, 0.04, 'triangle', 0.045);
  tone(ctx, root * 1.498, 0.22, 0.036, 'sine', 0.095);
  if (lucky) tone(ctx, root * 2, 0.26, 0.032, 'sine', 0.14);
}

export function triggerHaptic(style: 'light' | 'medium' | 'selection' = 'light'): void {
  if (typeof window === 'undefined') return;
  const haptics = (window as unknown as WinAudio).Capacitor?.Plugins?.Haptics;
  if (haptics) {
    try {
      if (style === 'selection' && haptics.selectionChanged) {
        void haptics.selectionChanged().catch(() => undefined);
        return;
      }
      if (haptics.impact) {
        void haptics.impact({ style: style === 'medium' ? 'MEDIUM' : 'LIGHT' }).catch(() => undefined);
        return;
      }
    } catch { /* fallback */ }
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(style === 'medium' ? 14 : 7);
    }
  } catch { /* ignore */ }
}

export function _resetAudioContextForTests(): void {
  cachedCtx = null;
}
