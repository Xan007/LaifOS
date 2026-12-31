import type { FishModel } from '@laifos/core';
import { acquireVoiceDucking, releaseVoiceDucking } from './audio-ducking';

export const DEFAULT_VOICE_WORKER_URL = (
  import.meta.env.VITE_API_URL ||
  'https://laifos-api.workzen.workers.dev'
).replace(/\/+$/, '');

export type FishSortBy = 'task_count' | 'score' | 'created_at';

export interface FishVoiceResult {
  id: string;
  title: string;
  description: string;
  coverImage?: string;
  sample?: string;
  languages: string[];
  author: string;
  taskCount: number;
  likeCount: number;
}

export class VoiceProviderError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(message: string, status = 502, code = 'VOICE_ERROR') {
    super(message);
    this.name = 'VoiceProviderError';
    this.status = status;
    this.code = code;
  }
}

export function resolveVoiceWorkerBase(opts?: {
  voiceWorkerUrl?: string;
}): string {
  const raw =
    opts?.voiceWorkerUrl?.trim() ||
    DEFAULT_VOICE_WORKER_URL;
  return raw.replace(/\/+$/, '');
}

export function validWorkerBase(base: string) {
  try {
    const url = new URL(base);
    return url.origin === base.replace(/\/+$/, '') &&
      (url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)));
  } catch {
    return false;
  }
}

function fishProxyUrl(workerBase: string): string {
  if (workerBase && !validWorkerBase(workerBase)) throw new VoiceProviderError('Revisa la dirección HTTPS del Worker.', 400);
  return `${workerBase.replace(/\/+$/, '')}/api/v1/voice/fish`;
}

async function readProxyError(res: Response, fallback: string): Promise<VoiceProviderError> {
  try {
    const json = (await res.json()) as { message?: string; error?: string };
    return new VoiceProviderError(json.message || fallback, res.status, json.error || 'FISH_ERROR');
  } catch {
    return new VoiceProviderError(fallback, res.status, 'FISH_ERROR');
  }
}

/** Prepends a Fish Audio S3 Pro inline prosody/emotion cue `[style]` when configured. */
export function applyFishDeliveryStyle(text: string, style?: string): string {
  const cleanText = text.trim();
  const cleanStyle = style?.replace(/[\[\]\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!cleanStyle || cleanText.startsWith('[')) return cleanText;
  return `[${cleanStyle.slice(0, 120)}] ${cleanText}`;
}

export async function synthesizeFishPcmStream(params: {
  apiKey: string;
  model: FishModel;
  voiceId?: string;
  text: string;
  style?: string;
  speed?: number;
  workerBase: string;
  signal?: AbortSignal;
}): Promise<ReadableStream<Uint8Array>> {
  const payloadText = applyFishDeliveryStyle(params.text, params.style).slice(0, 600);
  const res = await fetch(fishProxyUrl(params.workerBase), {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'tts',
      key: params.apiKey,
      text: payloadText,
      model: params.model,
      format: 'pcm',
      speed: params.model === 's3-pro-free' ? 1 : params.speed ?? 1,
      ...(params.voiceId?.trim() ? { referenceId: params.voiceId.trim() } : {}),
    }),
    signal: params.signal,
  });

  if (res.ok && /json|text\//i.test(res.headers.get('content-type') ?? '')) {
    throw await readProxyError(res, 'La ruta de voz no devolvió audio. Revisa el Worker.');
  }
  if (!res.ok || !res.body) {
    throw await readProxyError(res, 'Fish Audio no está disponible ahora.');
  }
  return res.body;
}

export async function searchFishVoices(params: {
  query: string;
  language: 'es' | 'en' | '';
  sortBy?: FishSortBy;
  page?: number;
  workerBase: string;
  signal?: AbortSignal;
}): Promise<{ items: FishVoiceResult[]; total: number; hasMore: boolean }> {
  const res = await fetch(fishProxyUrl(params.workerBase), {
    method: 'POST',
    credentials: 'omit',
    redirect: 'error',
    cache: 'no-store',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'search',
      // Older Workers require a nonempty field even for the public catalog.
      key: 'public',
      query: params.query.trim(),
      language: params.language,
      sortBy: params.sortBy ?? 'score',
      page: params.page ?? 1,
    }),
    signal: params.signal,
  });

  if (!res.ok) {
    throw await readProxyError(res, 'No se pudieron cargar las voces de Fish Audio.');
  }
  const result = await res.json() as { items: FishVoiceResult[]; total: number; hasMore: boolean };
  if (!Array.isArray(result?.items)) throw new VoiceProviderError('El Worker no devolvió un catálogo válido.');
  return result;
}

export function localSpanishVoices(): SpeechSynthesisVoice[] {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  return window.speechSynthesis.getVoices().filter(v => v.localService && /^es(?:[-_]|$)/i.test(v.lang));
}

if (typeof window !== 'undefined' && window.speechSynthesis) {
  try { window.speechSynthesis.getVoices(); } catch { /* unavailable */ }
}

export async function resolveLocalSpanishVoices(signal?: AbortSignal): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  const synth = window.speechSynthesis;
  const current = localSpanishVoices();
  if (current.length > 0 || synth.getVoices().length > 0 || typeof synth.addEventListener !== 'function') {
    return current;
  }
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      synth.removeEventListener('voiceschanged', finish);
      signal?.removeEventListener('abort', finish);
      resolve(localSpanishVoices());
    };
    const timer = setTimeout(finish, 250);
    synth.addEventListener('voiceschanged', finish, { once: true });
    signal?.addEventListener('abort', finish, { once: true });
  });
}

// Some speech engines omit both end and error after cancel().
let finishDeviceVoice: (() => void) | undefined;

export function cancelDeviceVoice() {
  finishDeviceVoice?.();
  if (typeof window !== 'undefined') {
    try { window.speechSynthesis?.cancel(); } catch { /* unavailable */ }
  }
}

export function speakDeviceTts(text: string, volume = 0.95, speed = 1, onDone?: () => void, onStart?: () => void, onUnavailable?: () => void, deviceVoiceUri?: string): void {
  if (typeof window === 'undefined') { onDone?.(); return; }
  if (!window.speechSynthesis) { onUnavailable?.(); onDone?.(); return; }
  try {
    const synth = window.speechSynthesis;
    cancelDeviceVoice();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'es-CO';
    utter.rate = Math.min(1.25, Math.max(0.85, speed * 1.02));
    utter.volume = Math.min(1, Math.max(0, volume));
    const voices = localSpanishVoices();
    const esVoice = voices.find(v => v.voiceURI === deviceVoiceUri)
      ?? voices.find(v => /^es[-_]CO$/i.test(v.lang))
      ?? voices.find(v => /^es[-_]419$/i.test(v.lang))
      ?? voices[0];
    if (!esVoice) { onUnavailable?.(); onDone?.(); return; }
    utter.voice = esVoice;
    utter.lang = esVoice.lang;
    utter.onstart = () => { if (!released) onStart?.(); };
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      finishDeviceVoice = undefined;
      releaseVoiceDucking();
      onDone?.();
    };
    finishDeviceVoice = release;
    acquireVoiceDucking();
    utter.onend = release;
    utter.onerror = (event) => {
      if (released) return;
      if (!['interrupted', 'canceled'].includes(event.error)) onUnavailable?.();
      release();
    };
    try { synth.speak(utter); } catch { onUnavailable?.(); release(); }
  } catch {
    onUnavailable?.(); onDone?.();
  }
}

export async function previewDeviceVoice(
  sampleText: string, speed: number, signal: AbortSignal, onAudioStart?: () => void, deviceVoiceUri?: string, volume = 0.95,
): Promise<{ ok: boolean; error?: string }> {
  let played = false;
  await new Promise<void>((resolve) => {
    const timer = setTimeout(cancel, 10000);
    function cancel() {
      cancelDeviceVoice();
      finish();
    }
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      resolve();
    }
    if (signal.aborted) return finish();
    signal.addEventListener('abort', cancel, { once: true });
    speakDeviceTts(sampleText, volume, speed, finish, () => {
      played = true;
      onAudioStart?.();
    }, undefined, deviceVoiceUri);
  });
  if (signal.aborted) return { ok: false };
  if (!played) return { ok: false, error: 'No se pudo iniciar la voz local. Revisa las voces en español del dispositivo.' };
  return { ok: true };
}
