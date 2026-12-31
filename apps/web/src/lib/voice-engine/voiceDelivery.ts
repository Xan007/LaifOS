import { createVoiceSchedule } from './orderedVoice';
import { resolveDeliveryStyle, resolveFishApiKeys, resolveProviderApiKeys, resolveSpokenCueText, type TtsProvider } from '@laifos/core';
import { buildVoiceCacheKey, DYNAMIC_ENCRYPTED_SLOT, getCachedClip, getMemoryCachedClip, putCachedClip } from './audio-cache';
import { isProviderPoolCoolingDown, runWithVoiceKeyRotation } from './key-pool';
import { getDecodedAudioBuffer, getSharedAudioContext, isPlaybackGenCurrent,
  playDecodedAudioBuffer, playPcm24kBuffer, playPcm24kStream, preDecodePcm24k } from './pcm-player';
import { synthesizeFishPcmStream } from './providers';
import { synthesizeGeminiStream } from './gemini-stream';
import { createPrefetchQueue } from './voice-prefetch';
import type { VoiceRuntimeConfig } from './workout-voice-runtime';

export function createVoiceDelivery(config: VoiceRuntimeConfig, vocabulary: Set<string>,
  playbackOrder: TtsProvider[], configuredOrder: TtsProvider[], labelFor: (p: TtsProvider, fallback?: boolean) => string,
  setEngine: (label: string) => void, isCritical: () => boolean) {
  const primaryProvider = playbackOrder[0] ?? 'device';
  const DEFAULT_LIVE_TIMEOUT_MS = 1100;
  const vs = config.voiceSettings;
  const fishKeys = resolveFishApiKeys(vs);
  const fishKey = fishKeys[0] ?? '';
  const fishModel = vs?.fishModel ?? 's3-pro-free';
  const fishVoiceId = vs?.fishVoiceId?.trim() || '';
  const geminiKeys = resolveProviderApiKeys(config.geminiApiKey, config.geminiApiKeys);
  const geminiKey = geminiKeys[0] ?? '';
  const geminiVoice = vs?.geminiVoice?.trim() || 'Kore';
  const deliveryStyle = resolveDeliveryStyle(vs) || undefined;
  const speed = vs?.speed ?? 1;
  const liveTimeoutMs = config.liveTimeoutMs ?? DEFAULT_LIVE_TIMEOUT_MS;
  const fishCacheVoice = fishModel + ':' + (fishVoiceId || 'default');
  const persistDynamic = config.allowDynamicCloud === true;

  const isCoolingDown = (p: 'fish' | 'gemini') =>
    isProviderPoolCoolingDown(p, p === 'fish' ? fishKeys : geminiKeys);

  const cacheKeyFor = (p: 'fish' | 'gemini', text: string, styleOverride?: string) =>
    buildVoiceCacheKey(p, p === 'fish' ? fishCacheVoice : geminiVoice, text, speed, styleOverride ?? deliveryStyle);

  async function warmCache(lines: readonly string[]) {
    if (vocabulary.size === 0) return;
    const reads = playbackOrder.flatMap(provider => {
      if (provider === 'device') return [];
      return lines.filter(line => vocabulary.has(line)).map(async line => {
        const spoken = resolveSpokenCueText(line, vs?.cueOverrides);
        const key = cacheKeyFor(provider, spoken);
        const clip = await getCachedClip(key, false, line);
        if (clip) preDecodePcm24k(key, clip);
      });
    });
    await Promise.allSettled(reads);
  }

  // Give the #1 provider time to answer before racing #2 in parallel.
  const commentSchedule = createVoiceSchedule(3200, 7500);
  const makeQueue = (memoryOnly = false) => createPrefetchQueue(
    () => {
      for (const p of configuredOrder) {
        if (p === 'device') return null;
        if (!isCoolingDown(p)) return { provider: p, voiceId: p === 'fish' ? fishCacheVoice : geminiVoice };
      }
      return null;
    },
    {
      fallback: (failedProvider) => {
        const idx = configuredOrder.indexOf(failedProvider);
        for (let i = Math.max(0, idx + 1); i < configuredOrder.length; i += 1) {
          const p = configuredOrder[i]!;
          if (p === 'device') return null;
          if (!isCoolingDown(p)) return { provider: p, voiceId: p === 'fish' ? fishCacheVoice : geminiVoice };
        }
        return null;
      },
      schedule: memoryOnly ? commentSchedule : undefined,
      memoryOnly, persistDynamic,
      onPrepared: config.onPrepared,
      onCooldown: () => undefined,
      fishKey, fishKeys, fishModel, fishVoiceId, geminiKey, geminiKeys, geminiVoice, deliveryStyle, speed, workerBase: config.workerBase,
    },
  );


  const liveSignal = (base: AbortSignal, ms = liveTimeoutMs) => AbortSignal.any([base, AbortSignal.timeout(ms)]);

  async function tryPlayCached(
    cacheKey: string,
    volume: number,
    base: AbortSignal,
    gen: number,
    label: string,
    cue: string,
    onAudioStart?: () => void,
    claim?: () => boolean,
  ): Promise<boolean> {
    if (typeof window !== 'undefined' && !getSharedAudioContext()) return false;
    const rate = cacheKey.includes('s3-pro:') && cacheKey.startsWith('fish:') ? 1 : speed;
    const decoded = getDecodedAudioBuffer(cacheKey);
    if (decoded) {
      if (base.aborted || (claim && !claim())) return false;
      setEngine(label);
      await playDecodedAudioBuffer(decoded, volume, base, gen, rate, onAudioStart);
      return true;
    }
    const mem = getMemoryCachedClip(cacheKey);
    if (mem) {
      if (base.aborted || (claim && !claim())) return false;
      setEngine(label);
      await playPcm24kBuffer(mem, volume, base, gen, rate, { cacheKey, onAudioStart });
      return true;
    }
    if (vocabulary.size === 0 && !persistDynamic) return false;
    const slot = cue || (persistDynamic ? DYNAMIC_ENCRYPTED_SLOT : undefined);
    // Never let a stalled database delay an imminent count or phase change.
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const idb = isCritical()
      ? await Promise.race([
          getCachedClip(cacheKey, false, slot),
          new Promise<null>(resolve => { timeout = setTimeout(() => resolve(null), 150); }),
        ]).finally(() => clearTimeout(timeout))
      : await getCachedClip(cacheKey, false, slot);
    if (idb && isPlaybackGenCurrent(gen) && !base.aborted) {
      if (base.aborted || (claim && !claim())) return false;
      setEngine(label);
      await playPcm24kBuffer(idb, volume, base, gen, rate, { cacheKey, onAudioStart });
      return true;
    }
    return false;
  }

  async function streamCue(
    engine: 'fish' | 'gemini', text: string, cacheKey: string, volume: number,
    base: AbortSignal, gen: number, preview?: { onAudioStart?: () => void }, style?: string, timeoutOverrideMs?: number, cacheSlot?: string,
    onAudioStart?: () => void,
  ): Promise<boolean> {
    const fish = engine === 'fish';
    const deadline = new AbortController();
    const timeout = timeoutOverrideMs ?? (fish ? liveTimeoutMs : (config.liveTimeoutMs ?? 2400));
    const timer = preview ? undefined : setTimeout(() => deadline.abort(), timeout);
    const signal = liveSignal(AbortSignal.any([base, deadline.signal]), fish ? 75_000 : 20_000);
    const activeStyle = style ?? deliveryStyle;
    let started = false;
    try {
      const spoken = preview || !vocabulary.has(text) ? text : resolveSpokenCueText(text, vs?.cueOverrides);
      const stream = await runWithVoiceKeyRotation(
        engine,
        fish ? fishKeys : geminiKeys,
        (apiKey) =>
          fish
            ? synthesizeFishPcmStream({
                apiKey, model: fishModel, voiceId: fishVoiceId || undefined,
                text: spoken, style: activeStyle, speed, workerBase: config.workerBase, signal,
              })
            : synthesizeGeminiStream({ apiKey, voiceName: geminiVoice, text: spoken, style: activeStyle, signal }),
        signal,
      );
      if (!isPlaybackGenCurrent(gen) || signal.aborted) {
        await stream.cancel().catch(() => undefined);
        return base.aborted || !isPlaybackGenCurrent(gen);
      }
      setEngine(labelFor(engine, engine !== primaryProvider));
      const streamSignal = preview ? base : AbortSignal.any([base, deadline.signal]);
      const full = await playPcm24kStream(stream, volume, streamSignal, gen, {
        cacheKey, rate: fish && fishModel === 's3-pro' ? 1 : speed,
        onAudioStart: () => {
          started = true;
          setEngine(labelFor(engine, engine !== primaryProvider));
          clearTimeout(timer);
          preview?.onAudioStart?.();
          onAudioStart?.();
        },
      });
      if (!started && !preview) return base.aborted || !isPlaybackGenCurrent(gen);
      const effectiveSlot = cacheSlot ?? (persistDynamic ? DYNAMIC_ENCRYPTED_SLOT : undefined);
      if (full.length >= 64) void putCachedClip(cacheKey, full, effectiveSlot);
      if (preview && !started) throw new Error('No se pudo iniciar la reproducción. Revisa el audio del navegador.');
      return true;
    } catch (err) {
      if (preview) throw err;
      if (base.aborted || !isPlaybackGenCurrent(gen) || started) return true;
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  return { isCoolingDown, cacheKeyFor, warmCache, makeQueue, tryPlayCached, streamCue };
}
