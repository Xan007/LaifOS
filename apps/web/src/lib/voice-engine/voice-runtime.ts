import { createVoiceSchedule } from './orderedVoice';
import {
  resolveFishApiKeys,
  resolveProviderApiKeys,
  resolveSpokenCueText,
  resolveVoiceProviderOrder,
  type TtsProvider,
  type VoiceSettings,
} from '@laifos/core';
import { DYNAMIC_ENCRYPTED_SLOT, getCachedClip, getMemoryCachedClip } from './audio-cache';
import { createVoiceDelivery } from './voiceDelivery';
import { getCurrentPlaybackGen, isPlaybackGenCurrent, playPcm24kBuffer, playWavBuffer,
  stopActiveVoicePlayback, stopPrimaryVoicePlayback } from './pcm-player';
import { hasNativeLocalTts, synthesizeNativeLocalWav } from './native-local-tts';
import {
  cancelDeviceVoice,
  localSpanishVoices,
  previewDeviceVoice,
  resolveLocalSpanishVoices,
  speakDeviceTts,
} from './providers';

const MAX_DYNAMIC_CHARS = 600;

export type VoiceSpeakPriority = 'critical' | 'normal' | 'ambient';

export interface VoiceFirstByteTimeouts {
  fishPaid?: number;
  fishFree?: number;
  gemini?: number;
  critical?: number;
}

export interface VoiceRuntimeConfig {
  voiceSettings?: VoiceSettings;
  geminiApiKey?: string;
  geminiApiKeys?: readonly string[];
  workerBase: string;
  cachedCloudOnly?: boolean;
  liveTimeoutMs?: number;
  fixedVocabulary?: ReadonlySet<string>;
  allowDynamicCloud?: boolean;
  allowFreeFishLive?: boolean;
  awaitDeviceEnd?: boolean;
  firstByteTimeoutsMs?: VoiceFirstByteTimeouts;
  labelFormat?: 'workout' | 'clean';
  onUnavailable?: () => void;
  onPrepared?: (text: string, ok: boolean) => void;
  onActiveEngineChange?: (label: string) => void;
}

export interface VoiceSpeakOptions {
  preparedComment?: boolean;
  localOnly?: boolean;
  allowDynamic?: boolean;
  allowCloudDynamic?: boolean;
  cueSlot?: string;
  deviceText?: string;
  detailText?: string;
  interruptDetail?: boolean;
  priority?: VoiceSpeakPriority;
  volume?: number;
  style?: string;
  onStart?: () => void;
}

export interface VoiceRuntime {
  prepareComments: (lines: readonly string[], signal: AbortSignal) => void;
  warmCache: (lines: readonly string[]) => Promise<void>;
  speak: (text: string, opts?: VoiceSpeakOptions) => Promise<boolean>;
  prefetch: (texts: readonly string[]) => void;
  previewVoice: (
    sampleText?: string,
    opts?: { onAudioStart?: () => void; useFallbackOrder?: boolean },
  ) => Promise<{ ok: boolean; error?: string }>;
  cancelPrefetch: () => void;
  interrupt: () => void;
  stop: () => void;
  dispose: (keepClosingCue?: boolean) => void;
  getEngineLabel: () => string;
  getPrimaryProvider: () => TtsProvider;
  isReady: (text: string) => Promise<boolean>;
}

function normalizeDynamicSpeech(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_DYNAMIC_CHARS);
}

export function createVoiceRuntime(config: VoiceRuntimeConfig): VoiceRuntime {
  const vs = config.voiceSettings;
  const vocabulary = config.fixedVocabulary ? new Set(config.fixedVocabulary) : new Set<string>();
  const allowDynamicCloud = config.allowDynamicCloud === true;
  const awaitDeviceEnd = config.awaitDeviceEnd === true;
  const labelFormat = config.labelFormat ?? 'clean';
  const timeouts = config.firstByteTimeoutsMs;

  const fishKeys = resolveFishApiKeys(vs);
  const fishKey = fishKeys[0] ?? '';
  const fishModel = vs?.fishModel ?? 's3-pro-free';
  const fishVoiceName = vs?.fishVoiceName?.trim() || '';
  const geminiKeys = resolveProviderApiKeys(config.geminiApiKey, config.geminiApiKeys);
  const geminiKey = geminiKeys[0] ?? '';
  const geminiVoice = vs?.geminiVoice?.trim() || 'Kore';
  const speed = vs?.speed ?? 1;
  const volFor = (p: TtsProvider, baseVol: number) => {
    const mult = vs?.providerVolumes?.[p] ?? 1;
    const cap = p === 'device' ? 2 : 1.5;
    return Math.min(cap, Math.max(0, baseVol * mult));
  };

  const rawOrder = resolveVoiceProviderOrder(vs);
  const configuredOrder = rawOrder.filter((p) =>
    p === 'device' ? true : p === 'fish' ? fishKeys.length > 0 : geminiKeys.length > 0,
  );
  // Credentials are needed for synthesis, not for replay of an existing clip.
  const playbackOrder = rawOrder.filter(
    (p) => configuredOrder.includes(p) || vs?.provider === p || vs?.providerOrder?.includes(p),
  );
  const primaryProvider: TtsProvider = playbackOrder[0] ?? 'device';
  const primaryRequested: TtsProvider = rawOrder[0] ?? 'device';

  let currentPriority: VoiceSpeakPriority | null = null;
  let speakAbort: AbortController | null = null;
  let detailAbort: AbortController | null = null;
  let detailGen = 0;
  let disposed = false;

  const stopDetailVoice = () => {
    detailGen += 1;
    detailAbort?.abort();
    detailAbort = null;
  };

  const labelFor = (provider: TtsProvider, fallback = false) => {
    if (labelFormat === 'workout') {
      const base = provider === 'fish'
        ? fishVoiceName ? `Fish — ${fishVoiceName}` : 'Fish Audio'
        : provider === 'gemini'
          ? `Gemini — ${geminiVoice}`
          : 'Voz del dispositivo';
      if (!fallback) return base;
      return provider === 'device' ? 'Respaldo local' : `Respaldo: ${base}`;
    }
    return provider === 'fish'
      ? fishVoiceName ? `Fish Audio (${fishVoiceName})` : 'Fish Audio'
      : provider === 'gemini'
        ? `Gemini (${geminiVoice})`
        : fallback ? 'Voz del dispositivo (respaldo)' : 'Voz del dispositivo';
  };

  let engineLabel = labelFor(primaryProvider);
  const setEngine = (next: string) => {
    if (engineLabel === next) return;
    engineLabel = next;
    config.onActiveEngineChange?.(next);
  };

  const { isCoolingDown, cacheKeyFor, warmCache, makeQueue, tryPlayCached, streamCue } =
    createVoiceDelivery(
      config,
      vocabulary,
      playbackOrder,
      configuredOrder,
      labelFor,
      setEngine,
      () => currentPriority === 'critical',
    );

  let comments: ReturnType<typeof makeQueue> | undefined;
  let prefetcher = makeQueue();
  function cancelPrefetch() {
    comments?.abort();
    prefetcher.abort();
    if (!disposed) prefetcher = makeQueue();
  }

  function playLocal(
    text: string,
    volume: number,
    fallback = false,
    onFailure?: () => void,
    onStart?: () => void,
  ) {
    setEngine(labelFor('device', fallback));
    const generation = getCurrentPlaybackGen();
    // On Android/Windows native shells, boost >100% works through Web Audio GainNode.
    if (volume > 1 && hasNativeLocalTts()) {
      const controller = speakAbort ?? undefined;
      void synthesizeNativeLocalWav(text, speed, vs?.deviceVoiceUri, controller?.signal).then(async (wav) => {
        if (disposed || !isPlaybackGenCurrent(generation)) return;
        if (wav && await playWavBuffer(wav, volume, controller?.signal, generation, onStart)) return;
        speakDeviceTts(text, volume, speed, undefined, onStart, () => {
          if (disposed || !isPlaybackGenCurrent(generation)) return;
          if (onFailure) return onFailure();
          setEngine('Sin voz local en español');
          config.onUnavailable?.();
        }, vs?.deviceVoiceUri);
      });
      return;
    }
    speakDeviceTts(
      text,
      volume,
      speed,
      undefined,
      onStart,
      () => {
        if (disposed || !isPlaybackGenCurrent(generation)) return;
        if (onFailure) return onFailure();
        setEngine('Sin voz local en español');
        config.onUnavailable?.();
      },
      vs?.deviceVoiceUri,
    );
  }

  async function playLocalAwait(
    text: string,
    volume: number,
    fallback: boolean,
    base: AbortSignal,
    gen: number,
    onStart?: () => void,
  ): Promise<boolean> {
    return await new Promise<boolean>((resolve) => {
      let started = false;
      let unavailable = false;
      let settled = false;
      const finish = (ok: boolean) => {
        if (settled) return;
        settled = true;
        base.removeEventListener('abort', onAbort);
        resolve(ok);
      };
      const onAbort = () => {
        cancelDeviceVoice();
        finish(true);
      };
      if (base.aborted || !isPlaybackGenCurrent(gen)) return finish(true);
      base.addEventListener('abort', onAbort, { once: true });
      setEngine(labelFor('device', fallback));
      speakDeviceTts(
        text,
        volume,
        speed,
        () => finish(started || !unavailable || base.aborted),
        () => {
          started = true;
          onStart?.();
        },
        () => {
          unavailable = true;
        },
        vs?.deviceVoiceUri,
      );
    });
  }

  async function playDetailChannel(text: string, volume: number, expectedDetailGen: number) {
    const controller = new AbortController();
    detailAbort = controller;
    const voices = await resolveLocalSpanishVoices(controller.signal);
    if (disposed || detailGen !== expectedDetailGen || controller.signal.aborted || !voices.length) return;
    // Keep Channel 2 slightly under Channel 1 so overlapping countdowns always cut through clearly.
    speakDeviceTts(text, volFor('device', volume * 0.9), speed, undefined, undefined, undefined, vs?.deviceVoiceUri);
  }

  function resolveLiveBudget(provider: 'fish' | 'gemini', priority: VoiceSpeakPriority): number {
    if (config.liveTimeoutMs !== undefined) return config.liveTimeoutMs;
    if (priority === 'critical' && timeouts?.critical !== undefined) return timeouts.critical;
    if (priority === 'critical') return 450;
    if (provider === 'gemini') {
      if (timeouts?.gemini !== undefined) return timeouts.gemini;
      // Give Gemini enough time to answer or rotate across keys before dropping to #2.
      return geminiKeys.length > 1 ? 4500 : 2800;
    }
    if (fishModel === 's3-pro-free') return timeouts?.fishFree ?? 1800;
    return timeouts?.fishPaid ?? 1800;
  }

  const canStream = (provider: 'fish' | 'gemini', priority: VoiceSpeakPriority = 'normal') =>
    !config.cachedCloudOnly &&
    !(priority === 'critical' && !allowDynamicCloud && config.liveTimeoutMs === undefined) &&
    configuredOrder.includes(provider) && !isCoolingDown(provider) &&
    (provider !== 'fish' || fishModel !== 's3-pro-free' || config.allowFreeFishLive || config.liveTimeoutMs !== undefined);
  const schedules = new Map<VoiceSpeakPriority, ReturnType<typeof createVoiceSchedule>>();
  async function speak(rawText: string, opts?: VoiceSpeakOptions): Promise<boolean> {
    const text = allowDynamicCloud ? normalizeDynamicSpeech(rawText) : rawText.trim();
    if (!text || disposed) return false;
    const priority = opts?.priority ?? 'normal';
    const volume = opts?.volume ?? 0.95;
    const comment = Boolean(opts?.preparedComment);
    const fixed = !comment && vocabulary.has(text);
    const isApprovedCheer = Boolean(opts?.cueSlot && /^cheer:\d+$/.test(opts.cueSlot));
    const isCloudDynamic =
      allowDynamicCloud || Boolean(opts?.allowCloudDynamic && text.length <= 180 && !/[\r\n]/.test(text));
    if (
      !comment && !opts?.localOnly &&
      !fixed &&
      !isApprovedCheer &&
      !isCloudDynamic &&
      (!opts?.allowDynamic || text.length > 140 || /[\r\n]/.test(text))
    ) {
      return false;
    }
    const spoken = fixed ? resolveSpokenCueText(text, vs?.cueOverrides) : text;
    if (priority === 'ambient' && currentPriority) return false;

    speakAbort?.abort();
    const interruptDetail = opts?.interruptDetail !== false;
    if (interruptDetail) {
      stopDetailVoice();
      stopActiveVoicePlayback();
    } else {
      stopPrimaryVoicePlayback();
    }
    const controller = new AbortController();
    speakAbort = controller;
    currentPriority = priority;
    const gen = getCurrentPlaybackGen();
    const myDetailGen = detailGen;
    let cursor = 0;
    const fullLocal = opts?.deviceText?.trim();
    const hybridDetail = opts?.detailText?.trim();
    const followUpDetail = (base: AbortSignal) => {
      if (hybridDetail && !base.aborted && !disposed && detailGen === myDetailGen) {
        void playDetailChannel(hybridDetail, volume, myDetailGen);
      }
    };
    const cacheSlot = opts?.cueSlot ?? (fixed ? text : allowDynamicCloud ? DYNAMIC_ENCRYPTED_SLOT : undefined);

    async function playNext(): Promise<boolean> {
      // Workout details stay on the device, even if a cloud voice is configured.
      if (opts?.localOnly || (!comment && !fixed && !isApprovedCheer && !isCloudDynamic)) {
        if (awaitDeviceEnd) {
          return await playLocalAwait(spoken, volume, false, controller.signal, gen, opts?.onStart);
        }
        playLocal(spoken, volume, false, undefined, opts?.onStart);
        return true;
      }
      const base = controller.signal;
      let missedCloudCue = false;
      while (cursor < playbackOrder.length) {
        const provider = playbackOrder[cursor++]!;
        if (base.aborted || !isPlaybackGenCurrent(gen)) return true;
        if (provider === 'device') {
          const voices = await resolveLocalSpanishVoices(base);
          if (base.aborted || !isPlaybackGenCurrent(gen)) return true;
          if (typeof window !== 'undefined' && !voices.length) continue;
          const localLine = fullLocal || hybridDetail || spoken;
          if (awaitDeviceEnd) {
            const ok = await playLocalAwait(localLine, volFor('device', volume), primaryProvider !== 'device', base, gen, opts?.onStart);
            if (ok) return true;
            continue;
          }
          playLocal(localLine, volFor('device', volume), primaryProvider !== 'device', () => void playNext(), opts?.onStart);
          if (missedCloudCue && spoken === text && !base.aborted && !disposed) {
            prefetcher.prefetch([text]);
          }
          return true;
        }
        const key = cacheKeyFor(provider, spoken, opts?.style);
        if (comment && !getMemoryCachedClip(key)) continue;
        try {
          if (await tryPlayCached(key, volFor(provider, volume), base, gen, labelFor(provider, provider !== primaryProvider), cacheSlot ?? '', opts?.onStart)) {
            followUpDetail(base);
            return true;
          }
        } catch {
          // A failed decode must not prevent playback through the next provider.
        }
        if (base.aborted || !isPlaybackGenCurrent(gen)) return true;

        if (canStream(provider, priority)) {
          const budget = resolveLiveBudget(provider, priority);
          const schedule = schedules.get(priority) ?? createVoiceSchedule(Math.max(1, Math.floor(budget * .65)), budget * 2);
          schedules.set(priority, schedule);
          const chain = [provider];
          const next = playbackOrder[cursor];
          if (next && next !== 'device') {
            chain.push(next);
            cursor++;
          }
          const picked = await schedule(chain, base, async (candidate, signal, claim) => {
            const candidateKey = cacheKeyFor(candidate, spoken, opts?.style);
            if (candidate !== provider) {
              if (await tryPlayCached(candidateKey, volFor(candidate, volume), signal, gen, labelFor(candidate, candidate !== primaryProvider), cacheSlot ?? '', opts?.onStart, claim)) return true;
              if (!canStream(candidate, priority)) return false;
            }
            if (signal.aborted || !isPlaybackGenCurrent(gen)) return false;
            return streamCue(candidate, text, candidateKey, volFor(candidate, volume), signal, gen, undefined, opts?.style,
              resolveLiveBudget(candidate, priority), cacheSlot, () => {
                if (claim()) opts?.onStart?.();
              });
          });
          if (picked) {
            followUpDetail(base);
            return true;
          }
          missedCloudCue = true;
        }
      }
      if (!base.aborted && isPlaybackGenCurrent(gen)) {
        setEngine('Sin voz disponible');
        config.onUnavailable?.();
        return false;
      }
      return true;
    }

    try {
      return await playNext();
    } finally {
      if (speakAbort === controller) {
        speakAbort = null;
        currentPriority = null;
      }
    }
  }

  async function previewVoice(
    sampleText = 'Diez segundos. Tres, dos, uno.',
    opts?: { onAudioStart?: () => void; useFallbackOrder?: boolean },
  ): Promise<{ ok: boolean; error?: string }> {
    if (disposed) return { ok: false };
    if (opts?.useFallbackOrder) {
      const ok = await speak(sampleText, { onStart: opts.onAudioStart, volume: 0.95 });
      return ok ? { ok: true } : { ok: false, error: 'No se pudo probar la voz.' };
    }
    stopDetailVoice();
    speakAbort?.abort();
    stopActiveVoicePlayback();
    const controller = new AbortController();
    speakAbort = controller;
    const gen = getCurrentPlaybackGen();
    try {
      if (primaryRequested === 'device') {
        const devVol = volFor('device', 0.95);
        if (devVol > 1 && hasNativeLocalTts()) {
          const wav = await synthesizeNativeLocalWav(sampleText, speed, vs?.deviceVoiceUri, controller.signal);
          if (controller.signal.aborted || !isPlaybackGenCurrent(gen)) return { ok: false };
          if (wav && await playWavBuffer(wav, devVol, controller.signal, gen, opts?.onAudioStart)) {
            return { ok: true };
          }
        }
        return await previewDeviceVoice(sampleText, speed, controller.signal, opts?.onAudioStart, vs?.deviceVoiceUri, devVol);
      }
      if (primaryRequested === 'fish' && !fishKey) {
        return { ok: false, error: 'Agrega tu clave de Fish Audio primero.' };
      }
      if (primaryRequested === 'gemini' && !geminiKey) {
        return { ok: false, error: 'Agrega tu clave de Google AI Studio primero.' };
      }
      const key = cacheKeyFor(primaryRequested, sampleText);
      const cached = await getCachedClip(key);
      if (controller.signal.aborted || !isPlaybackGenCurrent(gen)) return { ok: false };
      if (cached) {
        let started = false;
        await playPcm24kBuffer(
          cached,
          volFor(primaryRequested, 0.95),
          controller.signal,
          gen,
          primaryRequested === 'fish' && fishModel === 's3-pro' ? 1 : speed,
          {
            cacheKey: key,
            onAudioStart: () => {
              started = true;
              opts?.onAudioStart?.();
            },
          },
        );
        if (!started) throw new Error('No se pudo iniciar el audio.');
      } else {
        await streamCue(primaryRequested, sampleText, key, volFor(primaryRequested, 0.95), controller.signal, gen, opts ?? {});
      }
      return { ok: true };
    } catch (err) {
      if (err instanceof Error && /TimeoutError|AbortError/.test(err.name)) {
        return { ok: false, error: 'La voz tardó demasiado. Puedes probar otra voz o la del dispositivo.' };
      }
      return { ok: false, error: err instanceof Error ? err.message : 'No se pudo probar la voz.' };
    } finally {
      if (speakAbort === controller) speakAbort = null;
    }
  }

  return {
    speak,
    prepareComments(lines, signal) {
      if (disposed || signal.aborted) return;
      comments?.abort();
      const queue = makeQueue(true);
      comments = queue;
      signal.addEventListener('abort', () => queue.abort(), { once: true });
      queue.prefetch(lines);
    },
    warmCache,
    prefetch: (texts) => {
      if (disposed) return;
      if (allowDynamicCloud) {
        const normalized = texts.map(normalizeDynamicSpeech).filter(Boolean);
        if (normalized.length) prefetcher.prefetch(normalized);
        return;
      }
      prefetcher.prefetch(texts.filter((line) => vocabulary.has(line) && resolveSpokenCueText(line, vs?.cueOverrides) === line));
    },
    previewVoice,
    cancelPrefetch,
    interrupt: () => {
      stopDetailVoice();
      speakAbort?.abort();
      speakAbort = null;
      currentPriority = null;
      stopActiveVoicePlayback();
    },
    stop: () => {
      cancelPrefetch();
      stopDetailVoice();
      speakAbort?.abort();
      speakAbort = null;
      currentPriority = null;
      stopActiveVoicePlayback();
    },
    dispose: (keepClosingCue = false) => {
      disposed = true;
      cancelPrefetch();
      stopDetailVoice();
      if (!keepClosingCue || currentPriority !== 'critical') speakAbort?.abort();
      if (!keepClosingCue) stopActiveVoicePlayback();
    },
    isReady: async (text) => {
      if (primaryProvider === 'device') return localSpanishVoices().length > 0;
      if (allowDynamicCloud) {
        const normalized = normalizeDynamicSpeech(text);
        if (!normalized) return false;
        return Boolean(await getCachedClip(cacheKeyFor(primaryProvider, normalized), false, DYNAMIC_ENCRYPTED_SLOT));
      }
      return Boolean(await getCachedClip(cacheKeyFor(primaryProvider, resolveSpokenCueText(text, vs?.cueOverrides)), false, text));
    },
    getPrimaryProvider: () => primaryRequested,
    getEngineLabel: () => engineLabel,
  };
}

export function createNarrationVoiceRuntime(
  config: Omit<VoiceRuntimeConfig, 'fixedVocabulary' | 'allowDynamicCloud' | 'allowFreeFishLive' | 'awaitDeviceEnd' | 'labelFormat' | 'firstByteTimeoutsMs'>,
): VoiceRuntime {
  return createVoiceRuntime({
    ...config,
    allowDynamicCloud: true,
    allowFreeFishLive: true,
    awaitDeviceEnd: true,
    labelFormat: 'clean',
    firstByteTimeoutsMs: {
      fishPaid: 5_000,
      fishFree: 9_000,
      gemini: 5_000,
      critical: 5_000,
    },
  });
}
