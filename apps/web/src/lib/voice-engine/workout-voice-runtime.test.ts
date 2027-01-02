import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildVoiceCacheKey, clearVoiceAudioCache, getCachedClip, putCachedClip } from './audio-cache';
import { clearVoiceKeyPool } from './key-pool';
import {
  cancelVoicePrep,
  getVoicePrepSnapshot,
  regenerateSingleVoiceCue,
  resetVoicePrepNotice,
  startVoicePrep,
} from './voice-prep-manager';
import { createWorkoutVoiceRuntime } from './workout-voice-runtime';

describe('audio-cache', () => {
  beforeEach(async () => {
    await clearVoiceAudioCache();
  });

  it('normalizes cache keys by provider, voice, speed, and text', () => {
    expect(buildVoiceCacheKey('fish', 's3-pro-free:abc', '  Vas por   la MITAD ')).toBe(
      'fish:s3-pro-free:abc:1.00:vas por la mitad',
    );
  });

  it('stores and retrieves PCM clips from L1 memory cache', async () => {
    const key = buildVoiceCacheKey('gemini', 'Kore', 'Tres');
    const sample = new Uint8Array(128).fill(7);
    await putCachedClip(key, sample);
    const loaded = await getCachedClip(key);
    expect(loaded).not.toBeNull();
    expect(loaded?.byteLength).toBe(128);
    expect(loaded?.[0]).toBe(7);
  });
});

describe('createWorkoutVoiceRuntime', () => {
  const originalFetch = globalThis.fetch;

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    vi.unstubAllGlobals();
    clearVoiceKeyPool();
    await clearVoiceAudioCache();
    vi.restoreAllMocks();
  });

  const fish = {
    provider: 'fish', fishApiKey: 'test', fishModel: 's3-pro-free', geminiVoice: 'Kore',
    geminiFallback: false, speed: 1,
  } as const;

  it('races approved comment voices after delay, cancels the loser and still starts with Fish next time', async () => {
    vi.useFakeTimers();
    const calls: string[] = [];
    const cancelled: string[] = [];
    const data = btoa(String.fromCharCode(...new Uint8Array(128).fill(7)));
    globalThis.fetch = vi.fn(async (url, init) => {
      const remote = String(url).endsWith('/fish') ? 'fish' : 'gemini';
      calls.push(remote);
      if (remote === 'fish') return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => {
          cancelled.push(remote);
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
      return Response.json({ steps: [{ type: 'model_output', content: [{ type: 'audio', data }] }] });
    }) as typeof fetch;
    const runtime = createWorkoutVoiceRuntime({
      voiceSettings: { ...fish, providerOrder: ['fish', 'gemini', 'device'], geminiFallback: true },
      geminiApiKey: 'test', workerBase: '', cachedCloudOnly: true,
    });
    const controller = new AbortController();
    try {
      runtime.prepareComments(['Primera frase'], controller.signal);
      await vi.advanceTimersByTimeAsync(3199);
      expect(calls).toEqual(['fish']);
      await vi.advanceTimersByTimeAsync(1);
      expect(calls).toEqual(['fish', 'gemini']);
      expect(cancelled).toEqual(['fish']);
      runtime.prepareComments(['Segunda frase'], controller.signal);
      await vi.advanceTimersByTimeAsync(0);
      expect(calls).toEqual(['fish', 'gemini', 'fish', 'gemini']);
      expect(await getCachedClip(buildVoiceCacheKey('gemini', 'Kore', 'Segunda frase'))).toBeTruthy();
    } finally {
      controller.abort();
      runtime.dispose();
      vi.useRealTimers();
    }
  });

  it('does not send local-only text to a remote voice', async () => {
    globalThis.fetch = vi.fn();
    const runtime = createWorkoutVoiceRuntime({ voiceSettings: fish, workerBase: '' });
    await runtime.speak('Private cue', { localOnly: true });
    expect(globalThis.fetch).not.toHaveBeenCalled();
    runtime.dispose();
  });

  it('keeps exercise instructions local when allowCloudDynamic is not requested', async () => {
    globalThis.fetch = vi.fn();
    const runtime = createWorkoutVoiceRuntime({
      voiceSettings: { ...fish, fishModel: 's3-pro' }, workerBase: '',
    });
    await runtime.speak('Siguiente: Remo, 8 repeticiones.', { allowDynamic: true });
    expect(globalThis.fetch).not.toHaveBeenCalled();
    runtime.dispose();
  });

  it('prepares a dynamic comment once in memory and replays it with the chosen voice', async () => {
    const line = 'Un poco de calma.';
    const fetchMock = vi.fn(async () => new Response(new Uint8Array(128).fill(7)));
    globalThis.fetch = fetchMock;
    const rt = createWorkoutVoiceRuntime({ voiceSettings: fish, workerBase: '', cachedCloudOnly: true });
    const key = buildVoiceCacheKey('fish', 's3-pro-free:default', line);
    rt.prepareComments([line], new AbortController().signal);
    await vi.waitFor(async () => expect(await getCachedClip(key)).not.toBeNull());
    expect(await getCachedClip(key, true)).toBeNull();
    await rt.speak(line, { priority: 'ambient', preparedComment: true });
    expect(rt.getEngineLabel()).toBe('Fish Audio');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    rt.dispose();
  });

  it('cancels pending comment synthesis without fetching at playback time', async () => {
    const fetchMock = vi.fn().mockImplementation((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    globalThis.fetch = fetchMock;
    const rt = createWorkoutVoiceRuntime({ voiceSettings: fish, workerBase: '', cachedCloudOnly: true });
    const controller = new AbortController();
    rt.prepareComments(['Ritmo tranquilo.', 'Ya falta poco.'], controller.signal);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await rt.speak('Ritmo tranquilo.', { priority: 'ambient', preparedComment: true });
    await rt.speak('Tres', { priority: 'critical' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    controller.abort();
    expect(fetchMock.mock.calls[0]?.[1].signal.aborted).toBe(true);
    rt.dispose();
  });

  it('uses a prepared countdown without fetching or reapplying paid Fish speed', async () => {
    globalThis.fetch = vi.fn();
    const runtime = createWorkoutVoiceRuntime({ voiceSettings: { ...fish, fishModel: 's3-pro', speed: 1.2 }, workerBase: '' });
    await putCachedClip(buildVoiceCacheKey('fish', 's3-pro:default', 'Tres', 1.2), new Uint8Array(128));
    await runtime.speak('Tres', { priority: 'critical' });
    expect(globalThis.fetch).not.toHaveBeenCalled();
    expect(runtime.getEngineLabel()).toBe('Fish Audio');
    runtime.dispose();
  });

  it.each(['stop', 'dispose'] as const)('aborts active and queued prefetch on %s', async action => {
    const fetchMock = vi.fn().mockImplementation((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
    }));
    globalThis.fetch = fetchMock;
    const runtime = createWorkoutVoiceRuntime({ voiceSettings: fish, workerBase: '' });
    runtime.prefetch(['Tres', 'Dos']);
    runtime.prefetch(['Dos', 'Uno']);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    runtime[action]();
    expect(fetchMock.mock.calls[0]?.[1].signal.aborted).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('falls back to Gemini TTS when Fish Audio returns an error', async () => {
    const fakePcm = new Uint8Array(100).fill(1);
    const fakeB64 = btoa(String.fromCharCode(...fakePcm));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ message: 'Rate limited' }, { status: 429 }))
      .mockResolvedValueOnce(
        Response.json({
          steps: [
            {
              type: 'model_output',
              content: [{ type: 'audio', data: fakeB64, mime_type: 'audio/l16' }],
            },
          ],
        }),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const onEngine = vi.fn();
    const runtime = createWorkoutVoiceRuntime({
      voiceSettings: {
        provider: 'fish',
        providerOrder: ['fish', 'gemini', 'device'],
        fishApiKey: 'sk-fish',
        fishModel: 's3-pro',
        geminiVoice: 'Kore',
        geminiFallback: true,
        speed: 1,
      },
      geminiApiKey: 'sk-gemini',
      workerBase: 'https://worker.example',
      onActiveEngineChange: onEngine,
    });

    await runtime.speak('Mitad.', { priority: 'normal', volume: 0.9 });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://worker.example/api/v1/voice/fish');
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(onEngine).toHaveBeenCalledWith('Respaldo: Gemini — Kore');

    runtime.dispose();
  });

  it('respects custom providerOrder strictly when both providers have cached audio', async () => {
    globalThis.fetch = vi.fn();
    await putCachedClip(buildVoiceCacheKey('fish', 's3-pro-free:default', 'Tres'), new Uint8Array(128).fill(1));
    await putCachedClip(buildVoiceCacheKey('gemini', 'Kore', 'Tres'), new Uint8Array(128).fill(2));
    const rt = createWorkoutVoiceRuntime({
      voiceSettings: { ...fish, provider: 'gemini', providerOrder: ['gemini', 'fish', 'device'] },
      geminiApiKey: 'test',
      workerBase: '',
    });
    await rt.speak('Tres', { priority: 'critical' });
    expect(rt.getEngineLabel()).toBe('Gemini — Kore');
    expect(globalThis.fetch).not.toHaveBeenCalled();
    rt.dispose();
  });

  it('runs background prep once at a time, trims odd-byte PCM, and supports cancellation', async () => {
    let releaseFirst!: () => void;
    const firstGate = new Promise<void>((r) => { releaseFirst = r; });
    let calls = 0;
    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      calls += 1;
      if (calls === 1) {
        await firstGate;
        // Odd byte count (129 bytes) should still be cached cleanly as 128 bytes
        return new Response(new Uint8Array(129).fill(5));
      }
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
      });
    }) as typeof fetch;

    const target = {
      provider: 'fish' as const,
      providerLabel: 'Fish Audio',
      cacheVoiceId: 's3-pro-free:default',
      speed: 1,
      fishApiKeys: ['sk-test'],
      fishModel: 's3-pro-free' as const,
      fishVoiceId: '',
      geminiApiKeys: [],
      geminiVoice: 'Kore',
      workerBase: 'https://worker.example',
    };

    expect(startVoicePrep(target, ['Tres', 'Dos'])).toBe(true);
    // Rejects overlapping start while running
    expect(startVoicePrep(target, ['Tres', 'Dos'])).toBe(false);
    expect(getVoicePrepSnapshot().status).toBe('running');

    releaseFirst();
    await vi.waitFor(() => expect(getVoicePrepSnapshot().completed).toBe(1));
    const saved = await getCachedClip(buildVoiceCacheKey('fish', 's3-pro-free:default', 'Tres'));
    expect(saved?.byteLength).toBe(128);

    cancelVoicePrep();
    await vi.waitFor(() => expect(getVoicePrepSnapshot().status).toBe('cancelled'));
    resetVoicePrepNotice();
  });

  it('rotates to the second Fish key automatically on 429 and remembers the healthy key', async () => {
    const usedKeys: string[] = [];
    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { key: string };
      usedKeys.push(body.key);
      if (body.key === 'sk-fish-1') {
        return Response.json({ message: 'Rate limited' }, { status: 429 });
      }
      return new Response(new Uint8Array(128).fill(9));
    }) as typeof fetch;

    const target = {
      provider: 'fish' as const,
      providerLabel: 'Fish Audio',
      cacheVoiceId: 's3-pro-free:default',
      speed: 1,
      fishApiKeys: ['sk-fish-1', 'sk-fish-2'],
      fishModel: 's3-pro-free' as const,
      fishVoiceId: '',
      geminiApiKeys: [],
      geminiVoice: 'Kore',
      workerBase: 'https://worker.example',
    };

    expect(startVoicePrep(target, ['Tres', 'Dos'])).toBe(true);
    await vi.waitFor(() => expect(getVoicePrepSnapshot().status).toBe('done'));
    // With 2 healthy keys, parallel prep uses both keys and retries the failed cue on sk-fish-2.
    expect(usedKeys).toContain('sk-fish-1');
    expect(usedKeys.filter((k) => k === 'sk-fish-2').length).toBeGreaterThanOrEqual(2);
    resetVoicePrepNotice();
  });

  it('caches Fish Audio clips independently per voice and regenerates a single cue with custom text', async () => {
    const sentTexts: string[] = [];
    globalThis.fetch = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(String(init.body)) as { text: string; referenceId?: string };
      sentTexts.push(`${body.referenceId ?? 'default'}:${body.text}`);
      return new Response(new Uint8Array(128).fill(body.text === '¡A la mitad!' ? 42 : 7));
    }) as typeof fetch;

    const voiceA = {
      provider: 'fish' as const,
      providerLabel: 'Fish (Valentino)',
      cacheVoiceId: 's3-pro-free:voiceA',
      speed: 1,
      fishApiKeys: ['sk-fish'],
      fishModel: 's3-pro-free' as const,
      fishVoiceId: 'voiceA',
      geminiApiKeys: [],
      geminiVoice: 'Kore',
      workerBase: 'https://worker.example',
    };
    const voiceB = { ...voiceA, providerLabel: 'Fish (Sofía)', cacheVoiceId: 's3-pro-free:voiceB', fishVoiceId: 'voiceB' };

    expect(startVoicePrep(voiceA, ['Mitad.'])).toBe(true);
    await vi.waitFor(() => expect(getVoicePrepSnapshot().status).toBe('done'));
    expect(startVoicePrep(voiceB, ['Mitad.'])).toBe(true);
    await vi.waitFor(() => expect(getVoicePrepSnapshot().status).toBe('done'));

    const res = await regenerateSingleVoiceCue(voiceA, 'Mitad.', '¡A la mitad!');
    expect(res.ok).toBe(true);
    expect(sentTexts).toEqual(['voiceA:Mitad.', 'voiceB:Mitad.', 'voiceA:¡A la mitad!']);

    const clipA = await getCachedClip(buildVoiceCacheKey('fish', 's3-pro-free:voiceA', '¡A la mitad!'));
    const clipB = await getCachedClip(buildVoiceCacheKey('fish', 's3-pro-free:voiceB', 'Mitad.'));
    expect(clipA?.[0]).toBe(42);
    expect(clipB?.[0]).toBe(7);
    resetVoicePrepNotice();
  });

  it('uses prepared Gemini audio for critical cues when Fish is still queued', async () => {
    globalThis.fetch = vi.fn();
    const rt = createWorkoutVoiceRuntime({
      voiceSettings: { ...fish, geminiFallback: true }, geminiApiKey: 'test', workerBase: '',
    });
    await putCachedClip(buildVoiceCacheKey('gemini', 'Kore', 'Dos'), new Uint8Array(128).fill(1));
    await rt.speak('Dos', { priority: 'critical' });
    expect(rt.getEngineLabel()).toBe('Respaldo: Gemini — Kore');
    expect(globalThis.fetch).not.toHaveBeenCalled();
    rt.dispose();
  });

});
