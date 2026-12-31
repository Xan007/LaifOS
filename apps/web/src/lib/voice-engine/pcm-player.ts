/** Shared AudioContext + L0 AudioBuffer cache + gapless 24kHz PCM streaming player. */

import { cancelDeviceVoice } from './providers';
import { acquireVoiceDucking, releaseVoiceDucking } from './audio-ducking';

interface WinAudio extends Window {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

const PCM_SAMPLE_RATE = 24000;
const MAX_DECODED_BUFFERS = 96;
const TARGET_RMS = 0.22;
const MAX_NORM_GAIN = 2.6;
const PEAK_CEILING = 0.94;
const FADE_IN_SEC = 0.005;

let sharedCtx: AudioContext | null = null;
let playbackGen = 0;
let activeSources: AudioBufferSourceNode[] = [];
const decodedCache = new Map<string, AudioBuffer>();

export function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as WinAudio;
  const Ctor = w.AudioContext ?? w.webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedCtx || sharedCtx.state === 'closed') sharedCtx = new Ctor({ latencyHint: 'interactive' });
    if (sharedCtx.state === 'suspended') void sharedCtx.resume().catch(() => undefined);
    return sharedCtx;
  } catch {
    return null;
  }
}

export function unlockWorkoutAudio(): void {
  if (typeof window !== 'undefined') window.speechSynthesis?.getVoices();
  const ctx = getSharedAudioContext();
  if (ctx?.state === 'suspended') void ctx.resume().catch(() => undefined);
}

export function clearDecodedAudioCache(): void {
  decodedCache.clear();
}

export function getDecodedAudioBuffer(key: string): AudioBuffer | null {
  const hit = decodedCache.get(key);
  if (!hit) return null;
  decodedCache.delete(key);
  decodedCache.set(key, hit);
  return hit;
}

function storeDecodedBuffer(key: string, buffer: AudioBuffer): void {
  if (decodedCache.has(key)) decodedCache.delete(key);
  decodedCache.set(key, buffer);
  if (decodedCache.size > MAX_DECODED_BUFFERS) {
    const oldest = decodedCache.keys().next().value;
    if (oldest !== undefined) decodedCache.delete(oldest);
  }
}

export function stopPrimaryVoicePlayback(): void {
  playbackGen += 1;
  for (const src of activeSources) {
    try { src.stop(); src.disconnect(); } catch { /* already stopped */ }
  }
  activeSources = [];
}

export function stopActiveVoicePlayback(): void {
  stopPrimaryVoicePlayback();
  cancelDeviceVoice();
}

export const getCurrentPlaybackGen = () => playbackGen;
export const isPlaybackGenCurrent = (gen: number) => gen === playbackGen;

function pcm16ToFloat32(bytes: Uint8Array): Float32Array<ArrayBuffer> {
  const usable = bytes.length - (bytes.length % 2);
  const sampleCount = usable / 2;
  const out = new Float32Array(new ArrayBuffer(sampleCount * 4));
  const view = new DataView(bytes.buffer, bytes.byteOffset, usable);
  for (let i = 0; i < sampleCount; i += 1) out[i] = view.getInt16(i * 2, true) / 32768;
  return out;
}

const SILENCE_THRESHOLD = 0.012;
const LEAD_IN_SAMPLES = 96; // 4ms at 24kHz so the first consonant is never clipped
const TAIL_SAMPLES = 720; // 30ms natural decay tail at 24kHz

/** Trims dead leading/trailing silence from 24kHz TTS clips so Channel 1 -> Channel 2 handoff is tight. */
export function trimPcmSilence(samples: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  const len = samples.length;
  if (len < 1200) return samples;
  let first = -1;
  for (let i = 0; i < len; i += 1) {
    if (Math.abs(samples[i]!) > SILENCE_THRESHOLD) { first = i; break; }
  }
  if (first < 0) return samples;
  let last = first;
  for (let i = len - 1; i > first; i -= 1) {
    if (Math.abs(samples[i]!) > SILENCE_THRESHOLD) { last = i; break; }
  }
  const start = Math.max(0, first - LEAD_IN_SAMPLES);
  const end = Math.min(len, last + TAIL_SAMPLES);
  if (start === 0 && end === len) return samples;
  return samples.slice(start, end);
}

/** Gentle RMS loudness normalization with peak ceiling so Fish, Gemini, and custom cues match in volume. */
export function normalizePcmVoice(samples: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  const len = samples.length;
  if (len < 240) return samples;
  let sumSq = 0;
  let peak = 0;
  for (let i = 0; i < len; i += 1) {
    const s = samples[i]!;
    const abs = Math.abs(s);
    if (abs > peak) peak = abs;
    sumSq += s * s;
  }
  const rms = Math.sqrt(sumSq / len);
  if (rms < 0.008 || peak < 0.02) return samples;
  let gain = TARGET_RMS / rms;
  if (gain > MAX_NORM_GAIN) gain = MAX_NORM_GAIN;
  if (peak * gain > PEAK_CEILING) gain = PEAK_CEILING / peak;
  if (Math.abs(gain - 1) < 0.06) return samples;
  for (let i = 0; i < len; i += 1) {
    samples[i] = samples[i]! * gain;
  }
  return samples;
}

export function preDecodePcm24k(cacheKey: string, pcm: Uint8Array): void {
  if (decodedCache.has(cacheKey) || pcm.length < 2) return;
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    const samples = normalizePcmVoice(trimPcmSilence(pcm16ToFloat32(pcm)));
    const buffer = ctx.createBuffer(1, samples.length, PCM_SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    storeDecodedBuffer(cacheKey, buffer);
  } catch {
    // Ignore decode errors during background warm-up.
  }
}

function clampVolume(vol: number) {
  return Number.isFinite(vol) ? Math.min(2, Math.max(0, vol)) : 0.95;
}

function clampRate(rate: number) {
  return Number.isFinite(rate) ? Math.min(1.25, Math.max(0.85, rate)) : 1;
}

function scheduleAudioBuffer(
  ctx: AudioContext, buffer: AudioBuffer, gainNode: GainNode,
  startAt: number, gen: number, playbackRate = 1, onEnded?: () => void,
): number {
  if (buffer.length === 0 || gen !== playbackGen) {
    onEnded?.();
    return startAt;
  }
  const rate = clampRate(playbackRate);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  source.connect(gainNode);
  activeSources.push(source);
  source.onended = () => {
    activeSources = activeSources.filter((s) => s !== source);
    try { source.disconnect(); } catch { /* ignore */ }
    onEnded?.();
  };
  const when = Math.max(ctx.currentTime + 0.01, startAt);
  source.start(when);
  return when + buffer.duration / rate;
}

export async function playDecodedAudioBuffer(
  buffer: AudioBuffer, volume: number, signal?: AbortSignal,
  gen: number = ++playbackGen, playbackRate = 1, onAudioStart?: () => void,
): Promise<void> {
  const ctx = getSharedAudioContext();
  if (!ctx || gen !== playbackGen || signal?.aborted) return;
  if (ctx.state === 'suspended') {
    await Promise.race([ctx.resume().catch(() => undefined), new Promise<void>((r) => setTimeout(r, 150))]);
    if (gen !== playbackGen || signal?.aborted) return;
  }
  await new Promise<void>((resolve) => {
    if (gen !== playbackGen || signal?.aborted) { resolve(); return; }
    acquireVoiceDucking();
    const targetVol = clampVolume(volume);
    const gain = ctx.createGain();
    try {
      const t0 = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(targetVol, t0 + FADE_IN_SEC);
    } catch {
      gain.gain.value = targetVol;
    }
    gain.connect(ctx.destination);
    onAudioStart?.();
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      try { gain.disconnect(); } catch { /* ignore */ }
      releaseVoiceDucking();
      resolve();
    };
    const endAt = scheduleAudioBuffer(ctx, buffer, gain, ctx.currentTime + 0.01, gen, playbackRate, finish);
    // Safety fallback if the browser/test environment omits source.onended.
    const waitMs = Math.max(0, (endAt - ctx.currentTime) * 1000) + 60;
    const onAbort = () => { if (gen === playbackGen) stopActiveVoicePlayback(); finish(); };
    const timer = window.setTimeout(finish, waitMs);
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function playWavBuffer(
  wav: ArrayBuffer, volume: number, signal?: AbortSignal,
  gen: number = ++playbackGen, onAudioStart?: () => void,
): Promise<boolean> {
  const ctx = getSharedAudioContext();
  if (!ctx || wav.byteLength < 44 || gen !== playbackGen || signal?.aborted) return false;
  try {
    const decoded = await ctx.decodeAudioData(wav.slice(0));
    if (gen !== playbackGen || signal?.aborted) return true;
    await playDecodedAudioBuffer(decoded, volume, signal, gen, 1, onAudioStart);
    return true;
  } catch {
    return false;
  }
}

export function playPcm24kBuffer(
  pcm: Uint8Array, volume: number, signal?: AbortSignal,
  gen: number = ++playbackGen, playbackRate = 1,
  opts?: { cacheKey?: string; onAudioStart?: () => void },
): Promise<void> {
  const ctx = getSharedAudioContext();
  if (!ctx || pcm.length < 2 || gen !== playbackGen || signal?.aborted) return Promise.resolve();
  const samples = normalizePcmVoice(trimPcmSilence(pcm16ToFloat32(pcm)));
  const buffer = ctx.createBuffer(1, samples.length, PCM_SAMPLE_RATE);
  buffer.copyToChannel(samples, 0);
  if (opts?.cacheKey) storeDecodedBuffer(opts.cacheKey, buffer);
  return playDecodedAudioBuffer(buffer, volume, signal, gen, playbackRate, opts?.onAudioStart);
}

export async function playPcm24kStream(
  stream: ReadableStream<Uint8Array>, volume: number, signal?: AbortSignal,
  gen: number = ++playbackGen, opts?: { cacheKey?: string; onAudioStart?: () => void; rate?: number },
): Promise<Uint8Array> {
  const ctx = getSharedAudioContext();
  if (!ctx || gen !== playbackGen || signal?.aborted) {
    await stream.cancel().catch(() => undefined);
    return new Uint8Array(0);
  }
  if (ctx.state !== 'running') {
    await Promise.race([ctx.resume().catch(() => undefined), new Promise(r => setTimeout(r, 500))]);
    if (String(ctx.state) !== 'running') {
      await stream.cancel().catch(() => undefined);
      throw new Error('El navegador bloqueó el audio. Toca de nuevo para reproducir.');
    }
  }

  acquireVoiceDucking();
  const targetVol = clampVolume(volume);
  const gain = ctx.createGain();
  try {
    const t0 = ctx.currentTime;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(targetVol, t0 + FADE_IN_SEC);
  } catch {
    gain.gain.value = targetVol;
  }
  gain.connect(ctx.destination);
  // Keep live streamed PCM aligned with cached normalized cues (no sudden jumps).
  let compNode: DynamicsCompressorNode | null = null;
  let streamDest: AudioNode = gain;
  if (typeof ctx.createDynamicsCompressor === 'function') {
    try {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14;
      comp.knee.value = 12;
      comp.ratio.value = 3;
      comp.attack.value = 0.005;
      comp.release.value = 0.12;
      comp.connect(gain);
      compNode = comp;
      streamDest = comp;
    } catch {
      streamDest = gain;
    }
  }

  const reader = stream.getReader();
  const collected: Uint8Array[] = [];
  let totalBytes = 0;
  let remainder: Uint8Array = new Uint8Array(0);
  let nextTime = ctx.currentTime + 0.015;
  let started = false;

  const onAbort = () => { void reader.cancel().catch(() => undefined); };
  signal?.addEventListener('abort', onAbort, { once: true });

  try {
    while (gen === playbackGen && !signal?.aborted) {
      const { value, done } = await reader.read();
      if (done || signal?.aborted || gen !== playbackGen) break;
      if (!value?.length) continue;


      const combined = remainder.length > 0
        ? (() => { const m = new Uint8Array(remainder.length + value.length); m.set(remainder, 0); m.set(value, remainder.length); return m; })()
        : value;
      const usable = combined.length - (combined.length % 2);
      if (usable > 0) {
        let chunkBytes = combined.subarray(0, usable);
        let samples = pcm16ToFloat32(chunkBytes);
        if (!started) {
          let firstActive = -1;
          for (let i = 0; i < samples.length; i += 1) {
            if (Math.abs(samples[i]!) > SILENCE_THRESHOLD) { firstActive = i; break; }
          }
          if (firstActive < 0) {
            remainder = usable < combined.length ? combined.slice(usable) : new Uint8Array(0);
            continue;
          }
          const trimStart = Math.max(0, firstActive - LEAD_IN_SAMPLES);
          if (trimStart > 0) {
            samples = samples.slice(trimStart);
            chunkBytes = chunkBytes.subarray(trimStart * 2);
          }
        }
        const buf = ctx.createBuffer(1, samples.length, PCM_SAMPLE_RATE);
        buf.copyToChannel(samples, 0);
        collected.push(chunkBytes);
        totalBytes += chunkBytes.byteLength;
        nextTime = scheduleAudioBuffer(ctx, buf, streamDest as GainNode, nextTime, gen, opts?.rate);
        if (!started) { started = true; opts?.onAudioStart?.(); }
      }
      remainder = usable < combined.length ? combined.slice(usable) : new Uint8Array(0);
    }

    if (gen === playbackGen && !signal?.aborted && started) {
      const waitMs = Math.max(0, (nextTime - ctx.currentTime) * 1000) + 30;
      await new Promise<void>((r) => {
        const finish = () => {
          window.clearTimeout(t);
          signal?.removeEventListener('abort', finish);
          r();
        };
        const t = window.setTimeout(finish, waitMs);
        signal?.addEventListener('abort', finish, { once: true });
      });
    }
  } finally {
    signal?.removeEventListener('abort', onAbort);
    reader.releaseLock();
    try { compNode?.disconnect(); } catch { /* ignore */ }
    try { gain.disconnect(); } catch { /* ignore */ }
    releaseVoiceDucking();
  }

  if (signal?.aborted || gen !== playbackGen) return new Uint8Array(0);
  if (!started || remainder.length) throw new Error('La voz devolvió audio vacío o incompleto.');
  const full = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of collected) { full.set(chunk, offset); offset += chunk.length; }
  if (opts?.cacheKey && full.length >= 64) {
    const samples = normalizePcmVoice(trimPcmSilence(pcm16ToFloat32(full)));
    const decoded = ctx.createBuffer(1, samples.length, PCM_SAMPLE_RATE);
    decoded.copyToChannel(samples, 0);
    storeDecodedBuffer(opts.cacheKey, decoded);
  }
  return full;
}
