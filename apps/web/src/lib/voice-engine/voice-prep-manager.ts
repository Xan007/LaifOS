import { createVoiceSchedule } from './orderedVoice';
/** Module-level singleton background job manager for pre-generating workout voice cues. */

import { COUNTDOWN, WORKOUT_CUES, resolveSpokenCueText, type VoiceSettings } from '@laifos/core';
import { buildVoiceCacheKey, deleteCachedClip, getCachedClip, putCachedClip } from './audio-cache';
import { synthesizeGeminiStream } from './gemini-stream';
import { isProviderPoolCoolingDown, runWithVoiceKeyRotation } from './key-pool';
import { synthesizeFishPcmStream, VoiceProviderError } from './providers';

export type CloudVoiceProvider = 'fish' | 'gemini';

export interface VoicePrepTarget {
  provider: CloudVoiceProvider;
  providerLabel: string;
  cacheVoiceId: string;
  speed: number;
  deliveryStyle?: string;
  fishApiKeys: readonly string[];
  fishModel: VoiceSettings['fishModel'];
  fishVoiceId: string;
  geminiApiKeys: readonly string[];
  geminiVoice: string;
  cueOverrides?: Readonly<Record<string, string>>;
  workerBase: string;
}

export interface VoicePrepSnapshot {
  status: 'idle' | 'running' | 'done' | 'error' | 'cancelled';
  provider: CloudVoiceProvider | null;
  providerLabel: string;
  targetKey: string;
  completed: number;
  total: number;
  failed: number;
  currentText: string | null;
  notice: string;
  revision: number;
}

const ALLOWED_CUES = new Set<string>([...COUNTDOWN, ...Object.values(WORKOUT_CUES)]);
const isAllowedPrepLine = (line: string) => ALLOWED_CUES.has(line) || /^cheer:\d+$/.test(line);

const INITIAL_SNAPSHOT: VoicePrepSnapshot = {
  status: 'idle',
  provider: null,
  providerLabel: '',
  targetKey: '',
  completed: 0,
  total: 0,
  failed: 0,
  currentText: null,
  notice: '',
  revision: 0,
};

let state: VoicePrepSnapshot = { ...INITIAL_SNAPSHOT };
let activeAbort: AbortController | null = null;
const listeners = new Set<() => void>();

function emit(patch: Partial<VoicePrepSnapshot>): void {
  state = { ...state, ...patch };
  for (const fn of listeners) fn();
}

export function subscribeVoicePrep(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getVoicePrepSnapshot(): VoicePrepSnapshot {
  return state;
}

export function buildPrepTargetKey(target: Pick<VoicePrepTarget, 'provider' | 'cacheVoiceId' | 'speed'>): string {
  return `${target.provider}:${target.cacheVoiceId.toLowerCase()}:${target.speed.toFixed(2)}`;
}

async function readStreamToEvenPcm(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      if (value?.length) {
        chunks.push(value);
        total += value.length;
        if (total > 2 * 1024 * 1024) {
          await reader.cancel();
          throw new VoiceProviderError('El aviso es demasiado largo.', 400);
        }
      }
    }
  } finally {
    reader.releaseLock();
  }
  const usable = total - (total % 2);
  const merged = new Uint8Array(usable);
  let offset = 0;
  for (const chunk of chunks) {
    const take = Math.min(chunk.length, usable - offset);
    if (take <= 0) break;
    merged.set(chunk.subarray(0, take), offset);
    offset += take;
  }
  return merged;
}

async function synthesizeCueForTarget(
  target: VoicePrepTarget,
  canonicalCue: string,
  signal: AbortSignal,
  opts?: { force?: boolean; spokenOverride?: string; cacheOnly?: boolean; claim?: () => boolean },
): Promise<{ ok: boolean; stopReason?: string }> {
  const spokenText = opts?.spokenOverride?.trim() || resolveSpokenCueText(canonicalCue, target.cueOverrides);
  const key = buildVoiceCacheKey(target.provider, target.cacheVoiceId, spokenText, target.speed, target.deliveryStyle);
  if (!opts?.force && (await getCachedClip(key, false, canonicalCue))) return { ok: true };
  if (signal.aborted) return { ok: false };

  if (opts?.cacheOnly) return { ok: false, stopReason: 'Proveedor en pausa. Reintenta en un momento.' };
  const keys = target.provider === 'fish' ? target.fishApiKeys : target.geminiApiKeys;
  try {
    const pcm = await runWithVoiceKeyRotation(
      target.provider,
      keys,
      async (apiKey) => {
        const reqSignal = AbortSignal.any([
          signal,
          AbortSignal.timeout(target.provider === 'fish' ? 75_000 : 25_000),
        ]);
        const stream =
          target.provider === 'fish'
            ? await synthesizeFishPcmStream({
                apiKey,
                model: target.fishModel,
                voiceId: target.fishVoiceId || undefined,
                text: spokenText,
                style: target.deliveryStyle,
                speed: target.speed,
                workerBase: target.workerBase,
                signal: reqSignal,
              })
            : await synthesizeGeminiStream({
                apiKey,
                voiceName: target.geminiVoice,
                text: spokenText,
                style: target.deliveryStyle,
                signal: reqSignal,
              });
        return readStreamToEvenPcm(stream);
      },
      signal,
    );
    if (signal.aborted) return { ok: false };
    if (pcm.length >= 64 && pcm.some(Boolean)) {
      if (opts?.claim && !opts.claim()) return { ok: false };
      if (opts?.force) await deleteCachedClip(key, canonicalCue);
      if (signal.aborted) return { ok: false };
      await putCachedClip(key, pcm, canonicalCue);
      return { ok: true };
    }
    return { ok: false, stopReason: 'El proveedor devolvió audio vacío.' };
  } catch (err) {
    if (signal.aborted) return { ok: false };
    if (err instanceof VoiceProviderError && [401, 402, 403].includes(err.status)) {
      return { ok: false, stopReason: err.message };
    }
    if (err instanceof VoiceProviderError && err.status === 429) {
      return { ok: false, stopReason: `${target.providerLabel} alcanzó su límite temporal. Reintenta los que faltan en un momento.` };
    }
    return { ok: false, stopReason: err instanceof Error ? err.message : undefined };
  }
}

export async function regenerateSingleVoiceCue(
  target: VoicePrepTarget,
  canonicalCue: string,
  spokenText?: string,
): Promise<{ ok: boolean; error?: string }> {
  if (activeAbort || state.status === 'running') {
    return { ok: false, error: 'Espera a que termine o cancela la preparación en curso.' };
  }
  const controller = new AbortController();
  activeAbort = controller;
  const res = await synthesizeCueForTarget(target, canonicalCue, controller.signal, {
    force: true,
    spokenOverride: spokenText,
  });
  if (activeAbort === controller) activeAbort = null;
  emit({ revision: state.revision + 1 });
  return res.ok
    ? { ok: true }
    : { ok: false, error: res.stopReason || 'No se pudo regenerar este aviso.' };
}

export function startVoicePrep(
  target: VoicePrepTarget, rawLines: readonly string[], backups: readonly VoicePrepTarget[] = [],
): boolean {
  if (activeAbort || state.status === 'running') return false;
  const lines = rawLines.map((l) => l.trim()).filter(isAllowedPrepLine);
  if (lines.length === 0) return false;

  const controller = new AbortController();
  activeAbort = controller;
  const targetKey = buildPrepTargetKey(target);

  emit({
    status: 'running',
    provider: target.provider,
    providerLabel: target.providerLabel,
    targetKey,
    completed: 0,
    total: lines.length,
    failed: 0,
    currentText: lines[0] ?? null,
    notice: '',
  });

  void (async () => {
    let completed = 0;
    let failed = 0;
    let stopReason = '';
    let backedUp = 0;
    const chain = [target, ...backups];
    // During background prep there is no live countdown racing us; give provider #1
    // plenty of headroom before falling back to #2 (errors still fall back immediately).
    const schedule = createVoiceSchedule(10_000);

    let nextIdx = 0;
    const primaryKeyCount = target.provider === 'gemini' ? target.geminiApiKeys.length : target.fishApiKeys.length;
    const concurrency = target.provider === 'gemini'
      ? Math.min(4, Math.max(1, primaryKeyCount))
      : Math.min(2, Math.max(1, primaryKeyCount));

    const runWorker = async () => {
      while (!controller.signal.aborted && !stopReason) {
        const idx = nextIdx;
        if (idx >= lines.length) break;
        nextIdx += 1;
        const line = lines[idx]!;
        emit({ currentText: line });
        let reason = '';
        const picked = await schedule(chain, controller.signal, async (candidate, signal, claim) => {
          const keys = candidate.provider === 'fish' ? candidate.fishApiKeys : candidate.geminiApiKeys;
          const cooling = completed > 0 && isProviderPoolCoolingDown(candidate.provider, keys);
          emit({ provider: candidate.provider, providerLabel: candidate.providerLabel });
          const result = await synthesizeCueForTarget(candidate, line, signal, { cacheOnly: cooling, claim });
          if (result.stopReason) reason = result.stopReason;
          return result.ok;
        });
        if (controller.signal.aborted) break;
        if (picked && picked !== target) backedUp += 1;
        completed += 1;
        if (!picked) {
          failed += 1;
          if (reason) stopReason = reason;
        }
        emit({ completed, failed, revision: state.revision + 1 });
      }
    };

    await Promise.all(Array.from({ length: concurrency }, () => runWorker()));

    if (activeAbort !== controller) return;
    activeAbort = null;

    if (controller.signal.aborted) {
      emit({
        status: 'cancelled',
        currentText: null,
        notice: 'Preparación cancelada. Los avisos ya descargados se conservaron.',
        revision: state.revision + 1,
      });
      return;
    }

    if (stopReason || failed > 0) {
      emit({
        status: 'error',
        currentText: null,
        notice: stopReason || 'Algunos avisos no se pudieron descargar. Puedes reintentar los que faltan.',
        revision: state.revision + 1,
      });
      return;
    }

    emit({
      status: 'done',
      currentText: null,
      notice: backedUp ? `${backedUp} avisos con la voz de respaldo.` : 'Avisos listos.',
      revision: state.revision + 1,
    });
  })();

  return true;
}

export function cancelVoicePrep(): void {
  if (!activeAbort) return;
  const controller = activeAbort;
  controller.abort();
}

export function resetVoicePrepNotice(): void {
  if (state.status !== 'running') {
    emit({ ...INITIAL_SNAPSHOT, revision: state.revision });
  }
}

export function clearVoicePrepSession(): void {
  activeAbort?.abort();
  activeAbort = null;
  emit({ ...INITIAL_SNAPSHOT, revision: state.revision + 1 });
}
