import {
  COUNTDOWN, WORKOUT_CUES, resolveFishApiKeys, resolveProviderApiKeys,
  resolveSpokenCueText, resolveVoiceProviderOrder, type TtsProvider, type VoiceSettings,
} from '@laifos/core';
import { getCachedClip } from './audio-cache';
import { createVoiceDelivery } from './voiceDelivery';
import { getCurrentPlaybackGen, isPlaybackGenCurrent, playPcm24kBuffer,
  stopActiveVoicePlayback, stopPrimaryVoicePlayback } from './pcm-player';
import { localSpanishVoices, previewDeviceVoice, resolveLocalSpanishVoices, speakDeviceTts } from './providers';

export type VoiceSpeakPriority = 'critical' | 'normal' | 'ambient';

export interface VoiceRuntimeConfig {
  voiceSettings?: VoiceSettings;
  geminiApiKey?: string;
  geminiApiKeys?: readonly string[];
  workerBase: string;
  liveTimeoutMs?: number;
  onUnavailable?: () => void;
  onPrepared?: (text: string, ok: boolean) => void;
  onActiveEngineChange?: (label: string) => void;
}

interface SpeakOptions {
  localOnly?: boolean;
  allowDynamic?: boolean;
  cueSlot?: string;
  deviceText?: string;
  detailText?: string;
  interruptDetail?: boolean;
  priority?: VoiceSpeakPriority;
  volume?: number;
  style?: string;
}

export interface WorkoutVoiceRuntime {
  warmCache: (lines: readonly string[]) => Promise<void>;
  speak: (text: string, opts?: SpeakOptions) => Promise<void>;
  prefetch: (texts: readonly string[]) => void;
  previewVoice: (sampleText?: string, opts?: { onAudioStart?: () => void }) => Promise<{ ok: boolean; error?: string }>;
  cancelPrefetch: () => void;
  stop: () => void;
  dispose: (keepClosingCue?: boolean) => void;
  getEngineLabel: () => string;
  getPrimaryProvider: () => TtsProvider;
  isReady: (text: string) => Promise<boolean>;
}

const vocabulary = new Set<string>([...COUNTDOWN, ...Object.values(WORKOUT_CUES)]);

export function createWorkoutVoiceRuntime(config: VoiceRuntimeConfig): WorkoutVoiceRuntime {
  const vs = config.voiceSettings;
  const fishKeys = resolveFishApiKeys(vs);
  const fishKey = fishKeys[0] ?? '';
  const fishModel = vs?.fishModel ?? 's3-pro-free';
  const fishVoiceName = vs?.fishVoiceName?.trim() || '';
  const geminiKeys = resolveProviderApiKeys(config.geminiApiKey, config.geminiApiKeys);
  const geminiKey = geminiKeys[0] ?? '';
  const geminiVoice = vs?.geminiVoice?.trim() || 'Kore';
  const speed = vs?.speed ?? 1;

  const rawOrder = resolveVoiceProviderOrder(vs);
  const configuredOrder = rawOrder.filter((p) =>
    p === 'device' ? true : p === 'fish' ? fishKeys.length > 0 : geminiKeys.length > 0,
  );
  // Credentials are needed for synthesis, not for replay of an existing clip.
  const playbackOrder = rawOrder.filter(p => configuredOrder.includes(p) || vs?.provider === p || vs?.providerOrder?.includes(p));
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

  const labelFor = (provider: TtsProvider, fallback = false) =>
    provider === 'fish'
      ? fishVoiceName ? `Fish — ${fishVoiceName}` : 'Fish Audio'
      : provider === 'gemini'
        ? `Gemini — ${geminiVoice}`
        : fallback ? 'Respaldo local' : 'Voz del dispositivo';

  let engineLabel = labelFor(primaryProvider);
  const setEngine = (next: string) => {
    if (engineLabel === next) return;
    engineLabel = next;
    config.onActiveEngineChange?.(next);
  };

  const { isCoolingDown, cacheKeyFor, warmCache, makeQueue, tryPlayCached, streamCue } =
    createVoiceDelivery(config, vocabulary, playbackOrder, configuredOrder, labelFor, setEngine,
      () => currentPriority === 'critical');
  let prefetcher = makeQueue();
  function cancelPrefetch() {
    prefetcher.abort();
    if (!disposed) prefetcher = makeQueue();
  }

  function playLocal(text: string, volume: number, fallback = false, onFailure?: () => void) {
    setEngine(labelFor('device', fallback));
    const generation = getCurrentPlaybackGen();
    speakDeviceTts(text, volume, speed, undefined, undefined, () => {
      if (disposed || !isPlaybackGenCurrent(generation)) return;
      if (onFailure) return onFailure();
      setEngine('Sin voz local en español');
      config.onUnavailable?.();
    }, vs?.deviceVoiceUri);
  }

  async function playDetailChannel(text: string, volume: number, expectedDetailGen: number) {
    const controller = new AbortController();
    detailAbort = controller;
    const voices = await resolveLocalSpanishVoices(controller.signal);
    if (disposed || detailGen !== expectedDetailGen || controller.signal.aborted || !voices.length) return;
    // Keep Channel 2 slightly under Channel 1 so overlapping countdowns always cut through clearly.
    speakDeviceTts(text, Math.min(1, volume * 0.82), speed, undefined, undefined, undefined, vs?.deviceVoiceUri);
  }

  async function speak(
    rawText: string,
    opts?: SpeakOptions,
  ): Promise<void> {
    const text = rawText.trim();
    if (!text || disposed) return;
    const priority = opts?.priority ?? 'normal';
    const volume = opts?.volume ?? 0.95;
    const fixed = vocabulary.has(text);
    const isApprovedCheer = Boolean(opts?.cueSlot && /^cheer:\d+$/.test(opts.cueSlot));
    if (!opts?.localOnly && !fixed && !isApprovedCheer && (!opts?.allowDynamic || text.length > 140 || /[\r\n]/.test(text))) return;
    const spoken = fixed ? resolveSpokenCueText(text, vs?.cueOverrides) : text;
    if (priority === 'ambient' && currentPriority) return;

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
    const order = playbackOrder.values();
    const fullLocal = opts?.deviceText?.trim();
    const hybridDetail = opts?.detailText?.trim();
    const followUpDetail = (base: AbortSignal) => {
      if (hybridDetail && !base.aborted && !disposed && detailGen === myDetailGen) {
        void playDetailChannel(hybridDetail, volume, myDetailGen);
      }
    };
    const cacheSlot = opts?.cueSlot ?? (fixed ? text : undefined);
    async function playNext(): Promise<void> {
      // Workout details stay on the device, even if a cloud voice is configured.
      if (opts?.localOnly || (!fixed && !isApprovedCheer)) return playLocal(spoken, volume);
      const base = controller.signal;
      let missedCloudCue = false;
      for (const provider of order) {
        if (base.aborted || !isPlaybackGenCurrent(gen)) return;
        if (provider === 'device') {
          const voices = await resolveLocalSpanishVoices(base);
          if (base.aborted || !isPlaybackGenCurrent(gen)) return;
          if (typeof window !== 'undefined' && !voices.length) continue;
          const localLine = fullLocal || hybridDetail || spoken;
          playLocal(localLine, volume, primaryProvider !== 'device', () => void playNext());
          if (missedCloudCue && spoken === text && !base.aborted && !disposed) {
            prefetcher.prefetch([text]);
          }
          return;
        }
        const key = cacheKeyFor(provider, spoken, opts?.style);
        try {
          if (await tryPlayCached(key, volume, base, gen, labelFor(provider), cacheSlot ?? text)) {
            followUpDetail(base);
            return;
          }
        } catch {
          // A failed decode must not prevent playback through the next provider.
        }
        if (base.aborted || !isPlaybackGenCurrent(gen)) return;

        // Free Fish can queue for tens of seconds; only use it from cache during live workouts unless liveTimeoutMs is explicitly set.
        const isFreeFish = provider === 'fish' && fishModel === 's3-pro-free' && config.liveTimeoutMs === undefined;
        const canStreamLive = configuredOrder.includes(provider) && !isFreeFish && !isCoolingDown(provider);
        if (canStreamLive) {
          const liveBudget = config.liveTimeoutMs ?? (
            priority === 'critical'
              ? 350
              : provider === 'gemini' ? 1800 : 1400
          );
          if (await streamCue(provider, text, key, volume, base, gen, undefined, opts?.style, liveBudget, cacheSlot)) {
            followUpDetail(base);
            return;
          }
          missedCloudCue = true;
        }
      }
      if (!base.aborted && isPlaybackGenCurrent(gen)) {
        setEngine('Sin voz disponible');
        config.onUnavailable?.();
      }
    }
    try {
      await playNext();
    } finally {
      if (speakAbort === controller) { speakAbort = null; currentPriority = null; }
    }
  }

  async function previewVoice(
    sampleText = 'Diez segundos. Tres, dos, uno.',
    opts?: { onAudioStart?: () => void },
  ): Promise<{ ok: boolean; error?: string }> {
    if (disposed) return { ok: false };
    stopDetailVoice();
    speakAbort?.abort();
    stopActiveVoicePlayback();
    const controller = new AbortController();
    speakAbort = controller;
    const gen = getCurrentPlaybackGen();
    try {
      if (primaryRequested === 'device') return await previewDeviceVoice(sampleText, speed, controller.signal, opts?.onAudioStart, vs?.deviceVoiceUri);
      if (primaryRequested === 'fish' && !fishKey) return { ok: false, error: 'Agrega tu clave de Fish Audio primero.' };
      if (primaryRequested === 'gemini' && !geminiKey) return { ok: false, error: 'Agrega tu clave de Google AI Studio primero.' };
      const key = cacheKeyFor(primaryRequested, sampleText);
      const cached = await getCachedClip(key);
      if (controller.signal.aborted || !isPlaybackGenCurrent(gen)) return { ok: false };
      if (cached) {
        let started = false;
        await playPcm24kBuffer(cached, 0.95, controller.signal, gen, primaryRequested === 'fish' && fishModel === 's3-pro' ? 1 : speed, {
          cacheKey: key, onAudioStart: () => { started = true; opts?.onAudioStart?.(); },
        });
        if (!started) throw new Error('No se pudo iniciar el audio.');
      } else {
        await streamCue(primaryRequested, sampleText, key, 0.95, controller.signal, gen, opts ?? {});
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
    warmCache,
    prefetch: (texts) => {
      if (!disposed) {
        prefetcher.prefetch(texts.filter((line) => vocabulary.has(line) && resolveSpokenCueText(line, vs?.cueOverrides) === line));
      }
    },
    previewVoice,
    cancelPrefetch,
    stop: () => { cancelPrefetch(); stopDetailVoice(); speakAbort?.abort(); speakAbort = null; currentPriority = null; stopActiveVoicePlayback(); },
    dispose: (keepClosingCue = false) => {
      disposed = true;
      prefetcher.abort();
      stopDetailVoice();
      if (!keepClosingCue || currentPriority !== 'critical') speakAbort?.abort();
      if (!keepClosingCue) stopActiveVoicePlayback();
    },
    isReady: async (text) => {
      if (primaryProvider === 'device') return localSpanishVoices().length > 0;
      return Boolean(await getCachedClip(cacheKeyFor(primaryProvider, resolveSpokenCueText(text, vs?.cueOverrides)), false, text));
    },
    getPrimaryProvider: () => primaryRequested,
    getEngineLabel: () => engineLabel,
  };
}
