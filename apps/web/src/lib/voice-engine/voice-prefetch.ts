import { synthesizeGeminiStream } from './gemini-stream';
import type { FishModel } from '@laifos/core';
import { buildVoiceCacheKey, DYNAMIC_ENCRYPTED_SLOT, getCachedClip, putCachedClip } from './audio-cache';
import { runWithVoiceKeyRotation } from './key-pool';
import {
  synthesizeFishPcmStream,
  VoiceProviderError,
} from './providers';

async function readStreamToBytes(stream: ReadableStream<Uint8Array>): Promise<Uint8Array> {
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
      }
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    merged.set(c, offset);
    offset += c.length;
  }
  return merged;
}

export interface PrefetchContext {
  persistDynamic?: boolean;
  onPrepared?: (text: string, ok: boolean) => void;
  fallback?: (failedProvider: 'fish' | 'gemini') => { provider: 'fish' | 'gemini'; voiceId: string } | null;
  fishKey: string;
  fishKeys?: readonly string[];
  fishModel: FishModel;
  fishVoiceId: string;
  geminiKey: string;
  geminiKeys?: readonly string[];
  geminiVoice: string;
  deliveryStyle?: string;
  speed: number;
  workerBase: string;
  onCooldown: (provider: 'fish' | 'gemini', ms: number) => void;
}

export function createPrefetchQueue(
  getTarget: () => { provider: 'fish' | 'gemini'; voiceId: string } | null,
  ctx: PrefetchContext,
) {
  const abort = new AbortController();


  async function synthesizeOne(
    target: { provider: 'fish' | 'gemini'; voiceId: string },
    text: string,
    missedKey?: string,
  ): Promise<boolean | undefined> {
    const cacheSlot = ctx.persistDynamic ? DYNAMIC_ENCRYPTED_SLOT : undefined;
    const key = buildVoiceCacheKey(target.provider, target.voiceId, text, ctx.speed, ctx.deliveryStyle);
    if (key !== missedKey && await getCachedClip(key, Boolean(ctx.onPrepared), cacheSlot)) return true;
    if (abort.signal.aborted) return false;
    const reqSignal = AbortSignal.any([abort.signal, AbortSignal.timeout(target.provider === 'fish' ? 75_000 : 20_000)]);
    const keys = target.provider === 'fish'
      ? (ctx.fishKeys?.length ? ctx.fishKeys : ctx.fishKey ? [ctx.fishKey] : [])
      : (ctx.geminiKeys?.length ? ctx.geminiKeys : ctx.geminiKey ? [ctx.geminiKey] : []);
    if (!keys.length) return false;
    try {
      const bytes = await runWithVoiceKeyRotation(
        target.provider,
        keys,
        async (apiKey) =>
          target.provider === 'fish'
            ? await readStreamToBytes(
                await synthesizeFishPcmStream({
                  apiKey,
                  model: ctx.fishModel,
                  voiceId: ctx.fishVoiceId || undefined,
                  text,
                  style: ctx.deliveryStyle,
                  speed: ctx.speed,
                  workerBase: ctx.workerBase,
                  signal: reqSignal,
                }),
              )
            : await readStreamToBytes(await synthesizeGeminiStream({
                apiKey,
                voiceName: ctx.geminiVoice,
                text,
                style: ctx.deliveryStyle,
                signal: reqSignal,
              })),
        reqSignal,
      );
      const usable = bytes.length - (bytes.length % 2);
      const clean = usable === bytes.length ? bytes : bytes.subarray(0, usable);
      if (!abort.signal.aborted && clean.length >= 64 && clean.some(Boolean)) {
        await putCachedClip(key, clean, cacheSlot);
        return true;
      }
    } catch (err) {
      if (abort.signal.aborted) return;
      const isAuth = err instanceof VoiceProviderError && (err.status === 401 || err.status === 402);
      if (isAuth || (err instanceof VoiceProviderError && err.status === 429)) ctx.onCooldown(target.provider, isAuth ? 300_000 : 15_000);
    }
  }

  const pending = new Map<string, { target: { provider: 'fish' | 'gemini'; voiceId: string }; text: string; fallback: boolean }>();
  const inFlight = new Set<string>();
  let running = false;
  async function drain(missedKey?: string) {
    if (running) return;
    running = true;
    const nextJob = () => {
      for (const [key, job] of pending) {
        if (!inFlight.has(key)) {
          inFlight.add(key);
          return [key, job] as const;
        }
      }
      return null;
    };
    const worker = async () => {
      while (!abort.signal.aborted) {
        const entry = nextJob();
        if (!entry) break;
        const [key, job] = entry;
        try {
          let ready = getTarget()?.provider === job.target.provider && await synthesizeOne(job.target, job.text, missedKey);
          let resolved = key;
          const backup = job.fallback ? ctx.fallback?.(job.target.provider) : null;
          if (!ready && backup && !abort.signal.aborted) {
            resolved = buildVoiceCacheKey(backup.provider, backup.voiceId, job.text, ctx.speed, ctx.deliveryStyle);
            ready = await synthesizeOne(backup, job.text);
          }
          pending.delete(key);
          if (ctx.onPrepared && !abort.signal.aborted) {
            const clip = await getCachedClip(resolved, true, ctx.persistDynamic ? DYNAMIC_ENCRYPTED_SLOT : undefined);
            if (!abort.signal.aborted) ctx.onPrepared(job.text, !!clip);
          }
        } finally {
          inFlight.delete(key);
        }
      }
    };
    try {
      const concurrency = getTarget()?.provider === 'gemini' ? 2 : 1;
      await Promise.all(Array.from({ length: concurrency }, () => worker()));
    } finally {
      running = false;
    }
  }

  return {
    prefetch(texts: readonly string[], missedKey?: string, allowFallback = true) {
      const target = getTarget();
      if (!target || abort.signal.aborted) return;
      for (const raw of texts) {
        const text = raw.trim();
        if (!text || pending.size >= 40) continue;
        const key = buildVoiceCacheKey(target.provider, target.voiceId, text, ctx.speed, ctx.deliveryStyle);
        if (!pending.has(key)) pending.set(key, { target, text, fallback: allowFallback });
      }
      void drain(missedKey);
    },
    has: (key: string) => pending.has(key),
    abort() {
      pending.clear();
      abort.abort();
    },
  };
}
