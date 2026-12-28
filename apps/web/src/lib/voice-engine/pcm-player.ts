/** Shared AudioContext + L0 AudioBuffer cache + gapless 24kHz PCM streaming player. */

import { cancelDeviceVoice } from './providers';
import { acquireVoiceDucking, releaseVoiceDucking } from './audio-ducking';

interface WinAudio extends Window {
  AudioContext?: typeof AudioContext;
  webkitAudioContext?: typeof AudioContext;
}

const PCM_SAMPLE_RATE = 24000;
const MAX_DECODED_BUFFERS = 60;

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

/** Trims dead leading/trailing silence from 24kHz TTS clips so Channel 1 -> Channel 2 handoff is tight. */
export function trimPcmSilence(samples: Float32Array<ArrayBuffer>): Float32Array<ArrayBuffer> {
  const len = samples.length;
  if (len < 1200) return samples;
  const threshold = 0.004;
  let first = -1;
  for (let i = 0; i < len; i += 1) {
    if (Math.abs(samples[i]!) > threshold) { first = i; break; }
  }
  if (first < 0) return samples;
  let last = first;
  for (let i = len - 1; i > first; i -= 1) {
    if (Math.abs(samples[i]!) > threshold) { last = i; break; }
  }
  const start = Math.max(0, first - 240); // 10ms lead-in at 24kHz
  const end = Math.min(len, last + 960); // 40ms natural decay tail at 24kHz
  if (start === 0 && end === len) return samples;
  return samples.slice(start, end);
}

export function preDecodePcm24k(cacheKey: string, pcm: Uint8Array): void {
  if (decodedCache.has(cacheKey) || pcm.length < 2) return;
  const ctx = getSharedAudioContext();
  if (!ctx) return;
  try {
    const samples = trimPcmSilence(pcm16ToFloat32(pcm));
    const buffer = ctx.createBuffer(1, samples.length, PCM_SAMPLE_RATE);
    buffer.copyToChannel(samples, 0);
    storeDecodedBuffer(cacheKey, buffer);
  } catch {
    // Ignore decode errors during background warm-up.
  }
}

function clampVolume(vol: number) {
  return Number.isFinite(vol) ? Math.min(1, Math.max(0, vol)) : 0.95;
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
    const gain = ctx.createGain();
    gain.gain.value = clampVolume(volume);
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

export function playPcm24kBuffer(
  pcm: Uint8Array, volume: number, signal?: AbortSignal,
  gen: number = ++playbackGen, playbackRate = 1,
  opts?: { cacheKey?: string; onAudioStart?: () => void },
): Promise<void> {
  const ctx = getSharedAudioContext();
  if (!ctx || pcm.length < 2 || gen !== playbackGen || signal?.aborted) return Promise.resolve();
  const samples = trimPcmSilence(pcm16ToFloat32(pcm));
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
  const gain = ctx.createGain();
  gain.gain.value = clampVolume(volume);
  gain.connect(ctx.destination);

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
      if (done) break;
      if (!value?.length) continue;


      const combined = remainder.length > 0
        ? (() => { const m = new Uint8Array(remainder.length + value.length); m.set(remainder, 0); m.set(value, remainder.length); return m; })()
        : value;
      const usable = combined.length - (combined.length % 2);
      if (usable > 0) {
        const samples = pcm16ToFloat32(combined.subarray(0, usable));
        const buf = ctx.createBuffer(1, samples.length, PCM_SAMPLE_RATE);
        buf.copyToChannel(samples, 0);
        if (!started && !samples.some(s => Math.abs(s) > 0.0005)) {
          remainder = usable < combined.length ? combined.slice(usable) : new Uint8Array(0);
          continue;
        }
        collected.push(combined.subarray(0, usable));
        totalBytes += usable;
        nextTime = scheduleAudioBuffer(ctx, buf, gain, nextTime, gen, opts?.rate);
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
    try { gain.disconnect(); } catch { /* ignore */ }
    releaseVoiceDucking();
  }

  if (signal?.aborted || gen !== playbackGen) return new Uint8Array(0);
  if (!started || remainder.length) throw new Error('La voz devolvió audio vacío o incompleto.');
  const full = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of collected) { full.set(chunk, offset); offset += chunk.length; }
  if (opts?.cacheKey && full.length >= 64) {
    const samples = trimPcmSilence(pcm16ToFloat32(full));
    const decoded = ctx.createBuffer(1, samples.length, PCM_SAMPLE_RATE);
    decoded.copyToChannel(samples, 0);
    storeDecodedBuffer(opts.cacheKey, decoded);
  }
  return full;
}
