import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildVoiceCacheKey,
  clearVoiceAudioCache,
  getVoiceAudioCacheStats,
  putCachedClip,
} from '../src/lib/voice-engine/audio-cache';
import { createWorkoutVoiceRuntime } from '../src/lib/voice-engine/workout-voice-runtime';
describe('tts-providers', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(async () => {
    await clearVoiceAudioCache();
  });

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    await clearVoiceAudioCache();
    vi.restoreAllMocks();
  });

  it('includes speed in cache key and reports accurate cache byte stats', async () => {
    const slowKey = buildVoiceCacheKey('fish', 's3-pro-free:v1', 'Tres', 0.9);
    const fastKey = buildVoiceCacheKey('fish', 's3-pro-free:v1', 'Tres', 1.15);
    expect(slowKey).not.toBe(fastKey);

    await putCachedClip(slowKey, new Uint8Array(128).fill(3));
    const stats = await getVoiceAudioCacheStats();
    expect(stats.count).toBe(1);
    expect(stats.bytes).toBe(128);
  });

  it('keeps free Fish at server speed 1 and falls back to Gemini without middots', async () => {
    const fakePcm = new Uint8Array(100).fill(2);
    const fakeB64 = btoa(String.fromCharCode(...fakePcm));
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ message: 'Unauthorized' }, { status: 401 }))
      .mockResolvedValueOnce(
        Response.json({
          steps: [{ type: 'model_output', content: [{ type: 'audio', data: fakeB64 }] }],
        }),
      );
    globalThis.fetch = fetchMock as typeof fetch;

    const onEngine = vi.fn();
    const rt = createWorkoutVoiceRuntime({
      voiceSettings: {
        provider: 'fish',
        fishApiKey: 'sk-fish',
        fishModel: 's3-pro-free',
        fishVoiceId: 'voice123',
        geminiVoice: 'Aoede',
        geminiFallback: true,
        speed: 1.1,
      },
      geminiApiKey: 'sk-gemini',
      workerBase: 'https://worker.example',
      liveTimeoutMs: 500,
      onActiveEngineChange: onEngine,
    });

    await rt.speak('Descansa.', { priority: 'normal', volume: 0.9 });
    const sent = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as { speed?: number; referenceId?: string };
    expect(sent.speed).toBe(1);
    expect(sent.referenceId).toBe('voice123');
    expect(onEngine).toHaveBeenCalledWith('Respaldo: Gemini — Aoede');
    rt.dispose();
  });

  it('aborts slow live TTS call cleanly and falls back to local engine', async () => {
    globalThis.fetch = vi.fn().mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
        }),
    ) as typeof fetch;

    const onEngine = vi.fn();
    const rt = createWorkoutVoiceRuntime({
      voiceSettings: {
        provider: 'fish',
        fishApiKey: 'sk-fish',
        fishModel: 's3-pro-free',
        geminiVoice: 'Kore',
        geminiFallback: false,
        speed: 1,
      },
      workerBase: 'https://worker.example',
      liveTimeoutMs: 60,
      onActiveEngineChange: onEngine,
    });

    await rt.speak('Mitad.', { priority: 'normal', volume: 0.9 });
    expect(onEngine).toHaveBeenCalledWith('Respaldo local');
    rt.dispose();
  });

  it('does not wait for the network before falling back on a timed cue', async () => {
    globalThis.fetch = vi.fn(() => new Promise<Response>(() => {}));
    const rt = createWorkoutVoiceRuntime({
      voiceSettings: { provider: 'fish', fishApiKey: 'test', fishModel: 's3-pro-free',
        geminiVoice: 'Kore', geminiFallback: false, speed: 1 },
      workerBase: '',
    });
    await rt.speak('Tres', { priority: 'critical' });
    expect(rt.getEngineLabel()).toBe('Respaldo local');
    rt.dispose();
  });
});
