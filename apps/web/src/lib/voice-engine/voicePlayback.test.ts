import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildVoiceCacheKey, clearVoiceAudioCache, putCachedClip } from './audio-cache';
import { trimPcmSilence } from './pcm-player';
import { clearVoiceKeyPool } from './key-pool';
import { createWorkoutVoiceRuntime } from './workout-voice-runtime';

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

  it('plays cloud primary cue on Channel 1 and follows with local exercise detail on Channel 2 without losing Fish engine or cutting off on countdowns', async () => {
    globalThis.fetch = vi.fn();
    const events: string[] = [];
    const cancelSpy = vi.fn();
    let ctxInstance: { state: string } | null = null;
    class FakeAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      constructor() { ctxInstance = this; }
      resume = vi.fn(async () => {});
      createGain = () => ({ gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() });
      createBuffer = (_ch: number, len: number) => ({ length: len, duration: 0.01, copyToChannel: vi.fn() });
      createBufferSource = () => ({
        buffer: null,
        playbackRate: { value: 1 },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: () => { events.push('cloud'); },
        stop: vi.fn(),
        onended: null,
      });
    }
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      text: string;
      lang = '';
      rate = 1;
      volume = 1;
      voice: unknown = null;
      constructor(text: string) { this.text = text; }
    });
    vi.stubGlobal('window', {
      AudioContext: FakeAudioContext,
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
      speechSynthesis: {
        getVoices: () => [{ voiceURI: 'es-local', localService: true, lang: 'es-CO' }],
        speak: (u: { text: string; volume: number }) => { events.push(`local:${u.text}`); },
        cancel: cancelSpy,
      },
    });
    await putCachedClip(buildVoiceCacheKey('fish', 's3-pro-free:default', 'Vamos.'), new Uint8Array(128).fill(1));
    await putCachedClip(buildVoiceCacheKey('fish', 's3-pro-free:default', 'Tres'), new Uint8Array(128).fill(2));
    const runtime = createWorkoutVoiceRuntime({
      voiceSettings: { ...fish, cueOverrides: { 'Cambio.': 'Vamos.' } },
      workerBase: '',
    });
    await runtime.speak('Cambio.', {
      priority: 'critical',
      deviceText: 'Siguiente: Flexiones, 12 repeticiones.',
      detailText: 'Flexiones, 12 repeticiones.',
    });
    await vi.waitFor(() => expect(events).toEqual(['cloud', 'local:Flexiones, 12 repeticiones.']));
    expect(runtime.getEngineLabel()).toBe('Fish Audio');

    // Countdown on Channel 1 layers on top without cancelling Channel 2.
    cancelSpy.mockClear();
    await runtime.speak('Tres', { priority: 'critical', interruptDetail: false });
    expect(cancelSpy).not.toHaveBeenCalled();
    expect(events).toEqual(['cloud', 'local:Flexiones, 12 repeticiones.', 'cloud']);

    // A new phase cue DOES cancel Channel 2 so stale exercise details don't linger.
    await runtime.speak('Descansa.', { priority: 'critical', interruptDetail: true });
    expect(cancelSpy).toHaveBeenCalled();
    expect(globalThis.fetch).not.toHaveBeenCalled();
    runtime.dispose();
    if (ctxInstance) (ctxInstance as { state: string }).state = 'closed';
  });

  it('plays cloud cue cleanly when no local Spanish voice is installed', async () => {
    globalThis.fetch = vi.fn();
    const startedSources = vi.fn();
    let ctxInstance: { state: string } | null = null;
    class FakeAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      constructor() { ctxInstance = this; }
      resume = vi.fn(async () => {});
      createGain = () => ({ gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() });
      createBuffer = (_ch: number, len: number) => ({ length: len, duration: 0.01, copyToChannel: vi.fn() });
      createBufferSource = () => ({ buffer: null, playbackRate: { value: 1 }, connect: vi.fn(), disconnect: vi.fn(), start: startedSources, stop: vi.fn(), onended: null });
    }
    vi.stubGlobal('window', {
      AudioContext: FakeAudioContext,
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
      speechSynthesis: {
        getVoices: () => [{ voiceURI: 'en-local', localService: true, lang: 'en-US' }],
        speak: vi.fn(),
        cancel: vi.fn(),
      },
    });
    await putCachedClip(buildVoiceCacheKey('fish', 's3-pro-free:default', 'Cambio.'), new Uint8Array(128).fill(1));
    const runtime = createWorkoutVoiceRuntime({ voiceSettings: fish, workerBase: '' });
    await runtime.speak('Cambio.', {
      priority: 'critical',
      deviceText: 'Siguiente: Flexiones, 12 repeticiones.',
      detailText: 'Flexiones, 12 repeticiones.',
    });
    expect(runtime.getEngineLabel()).toBe('Fish Audio');
    expect(startedSources).toHaveBeenCalledOnce();
    expect(globalThis.fetch).not.toHaveBeenCalled();
    runtime.dispose();
    if (ctxInstance) (ctxInstance as { state: string }).state = 'closed';
  });

  it('streams Gemini TTS live when Gemini is first in providerOrder, caches it, and follows with local detail', async () => {
    const fakePcm = new Uint8Array(128).fill(7);
    const fakeB64 = btoa(String.fromCharCode(...fakePcm));
    const events: string[] = [];
    let ctxInstance: { state: string } | null = null;
    class FakeAudioContext {
      state = 'running';
      currentTime = 0;
      destination = {};
      constructor() { ctxInstance = this; }
      resume = vi.fn(async () => {});
      createGain = () => ({ gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() });
      createBuffer = (_ch: number, len: number) => ({ length: len, duration: 0.01, copyToChannel: vi.fn() });
      createBufferSource = () => ({
        buffer: null,
        playbackRate: { value: 1 },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: () => { events.push('gemini'); },
        stop: vi.fn(),
        onended: null,
      });
    }
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      text: string;
      lang = '';
      rate = 1;
      volume = 1;
      voice: unknown = null;
      constructor(text: string) { this.text = text; }
    });
    vi.stubGlobal('window', {
      AudioContext: FakeAudioContext,
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
      speechSynthesis: {
        getVoices: () => [{ voiceURI: 'es-local', localService: true, lang: 'es-CO' }],
        speak: (u: { text: string }) => { events.push(`local:${u.text}`); },
        cancel: vi.fn(),
      },
    });
    const fetchMock = vi.fn().mockResolvedValue(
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

    const runtime = createWorkoutVoiceRuntime({
      voiceSettings: {
        provider: 'gemini',
        providerOrder: ['gemini', 'fish', 'device'],
        fishModel: 's3-pro-free',
        geminiVoice: 'Kore',
        geminiFallback: true,
        speed: 1,
      },
      geminiApiKey: 'sk-gemini-test',
      workerBase: '',
    });

    await runtime.speak('Prepárate.', {
      priority: 'normal',
      deviceText: 'Prepárate: Plancha, 30 segundos.',
      detailText: 'Plancha, 30 segundos.',
    });

    await vi.waitFor(() => expect(events).toEqual(['gemini', 'local:Plancha, 30 segundos.']));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://generativelanguage.googleapis.com/v1beta/interactions');
    expect(runtime.getEngineLabel()).toBe('Gemini — Kore');

    // Second call hits cache without another network request.
    await runtime.speak('Prepárate.', { priority: 'normal' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    runtime.dispose();
    if (ctxInstance) (ctxInstance as { state: string }).state = 'closed';
  });

  it('falls back to the next provider when Gemini exceeds liveTimeoutMs', async () => {
    const spokenLocal: string[] = [];
    vi.stubGlobal('SpeechSynthesisUtterance', class {
      text: string;
      lang = '';
      rate = 1;
      volume = 1;
      voice: unknown = null;
      constructor(text: string) { this.text = text; }
    });
    vi.stubGlobal('window', {
      setTimeout: globalThis.setTimeout,
      clearTimeout: globalThis.clearTimeout,
      speechSynthesis: {
        getVoices: () => [{ voiceURI: 'es-local', localService: true, lang: 'es-CO' }],
        speak: (u: { text: string }) => { spokenLocal.push(u.text); },
        cancel: vi.fn(),
      },
    });
    globalThis.fetch = vi.fn().mockImplementation((_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')));
    })) as typeof fetch;

    const runtime = createWorkoutVoiceRuntime({
      voiceSettings: {
        provider: 'gemini',
        providerOrder: ['gemini', 'device'],
        fishModel: 's3-pro-free',
        geminiVoice: 'Kore',
        geminiFallback: true,
        speed: 1,
      },
      geminiApiKey: 'sk-gemini-slow',
      workerBase: '',
      liveTimeoutMs: 40,
    });

    await runtime.speak('Prepárate.', {
      priority: 'normal',
      deviceText: 'Prepárate: Plancha, 30 segundos.',
      detailText: 'Plancha, 30 segundos.',
    });

    expect(spokenLocal).toEqual(['Prepárate: Plancha, 30 segundos.']);
    runtime.dispose();
  });

  it('trims leading and trailing TTS dead silence while keeping a short lead-in and decay tail', () => {
    const samples = new Float32Array(new ArrayBuffer(24_000 * 4)); // 1.0s at 24kHz
    // Put speech between 0.25s (6000) and 0.50s (12000), leaving 250ms leading and 500ms trailing silence.
    for (let i = 6000; i < 12000; i += 1) samples[i] = 0.25;
    const trimmed = trimPcmSilence(samples);
    expect(trimmed.length).toBeLessThan(8000); // ~0.25s speech + 10ms lead + 40ms tail = ~7200 samples
    expect(trimmed.length).toBeGreaterThan(6000);
  });

  it('returns clear error in previewVoice when Fish API key is missing', async () => {
    const runtime = createWorkoutVoiceRuntime({
      voiceSettings: {
        provider: 'fish',
        fishModel: 's3-pro-free',
        geminiVoice: 'Kore',
        geminiFallback: false,
        speed: 1,
      },
      workerBase: 'https://worker.example',
    });
    const res = await runtime.previewVoice('Hola');
    expect(res.ok).toBe(false);
    expect(res.error).toContain('Fish Audio');
    runtime.dispose();
  });
});
