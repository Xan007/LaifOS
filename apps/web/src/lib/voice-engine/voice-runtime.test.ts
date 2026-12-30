import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearVoiceAudioCache } from './audio-cache';
import {
  COOK_VOICE_LEGACY_ENABLED_KEY,
  COOK_VOICE_PREFS_KEY,
  DEFAULT_COOK_VOICE_PREFS,
  loadCookVoicePrefs,
  normalizeCookVoicePrefs,
  saveCookVoicePrefs,
} from './cook-voice-prefs';
import { clearVoiceKeyPool } from './key-pool';
import { createNarrationVoiceRuntime } from './voice-runtime';

function setupFakeAudio(events: string[], opts?: { hasSpanishDeviceVoice?: boolean }) {
  const hasEs = opts?.hasSpanishDeviceVoice ?? true;
  let ctxInstance: { state: string } | null = null;

  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    destination = {};
    constructor() {
      ctxInstance = this;
    }
    resume = vi.fn(async () => {});
    createGain = () => ({ gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() });
    createBuffer = (_ch: number, len: number) => ({
      length: len,
      duration: 0.01,
      copyToChannel: vi.fn(),
    });
    createBufferSource = () => {
      const node = {
        buffer: null,
        playbackRate: { value: 1 },
        connect: vi.fn(),
        disconnect: vi.fn(),
        onended: null as null | (() => void),
        start: () => {
          events.push('pcm');
          setTimeout(() => node.onended?.(), 5);
        },
        stop: vi.fn(),
      };
      return node;
    };
  }

  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      text: string;
      lang = '';
      rate = 1;
      volume = 1;
      voice: unknown = null;
      onstart: null | (() => void) = null;
      onend: null | (() => void) = null;
      onerror: null | ((e: { error: string }) => void) = null;
      constructor(text: string) {
        this.text = text;
      }
    },
  );

  vi.stubGlobal('window', {
    AudioContext: FakeAudioContext,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    speechSynthesis: {
      getVoices: () =>
        hasEs
          ? [{ voiceURI: 'es-local', localService: true, lang: 'es-CO' }]
          : [{ voiceURI: 'en-local', localService: true, lang: 'en-US' }],
      speak: (u: { text: string; onstart?: () => void; onend?: () => void }) => {
        events.push(`device:${u.text}`);
        u.onstart?.();
        setTimeout(() => u.onend?.(), 5);
      },
      cancel: vi.fn(),
    },
  });

  return {
    closeCtx: () => {
      if (ctxInstance) ctxInstance.state = 'closed';
    },
  };
}

describe('createNarrationVoiceRuntime', () => {
  const originalFetch = globalThis.fetch;

  afterEach(async () => {
    globalThis.fetch = originalFetch;
    vi.unstubAllGlobals();
    clearVoiceKeyPool();
    await clearVoiceAudioCache();
    vi.restoreAllMocks();
  });

  it('respects Fish first in providerOrder including s3-pro-free live streaming and caches replays', async () => {
    const events: string[] = [];
    const { closeCtx } = setupFakeAudio(events);
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array(128).fill(7)));
    globalThis.fetch = fetchMock as typeof fetch;

    const rt = createNarrationVoiceRuntime({
      voiceSettings: {
        provider: 'fish',
        providerOrder: ['fish', 'gemini', 'device'],
        fishApiKey: 'sk-fish-test',
        fishModel: 's3-pro-free',
        fishVoiceName: 'Valentino',
        geminiVoice: 'Kore',
        geminiFallback: true,
        speed: 1,
      },
      geminiApiKey: 'sk-gemini-test',
      workerBase: 'https://worker.example',
    });

    const onStart = vi.fn();
    const ok = await rt.speak('Sartén. Sofríe la cebolla a fuego medio.', { onStart });
    expect(ok).toBe(true);
    expect(onStart).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://worker.example/api/v1/voice/fish');
    expect(rt.getEngineLabel()).toBe('Fish Audio (Valentino)');
    expect(events).toEqual(['pcm']);

    // Replay uses RAM cache without hitting network again.
    await rt.speak('Sartén. Sofríe la cebolla a fuego medio.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['pcm', 'pcm']);

    rt.dispose();
    closeCtx();
  });

  it('respects Gemini first in providerOrder and handles long multi-line text', async () => {
    const events: string[] = [];
    const { closeCtx } = setupFakeAudio(events);
    const fakeB64 = btoa(String.fromCharCode(...new Uint8Array(128).fill(9)));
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

    const rt = createNarrationVoiceRuntime({
      voiceSettings: {
        provider: 'gemini',
        providerOrder: ['gemini', 'fish', 'device'],
        fishApiKey: 'sk-fish-test',
        fishModel: 's3-pro',
        geminiVoice: 'Aoede',
        geminiFallback: true,
        speed: 1,
      },
      geminiApiKey: 'sk-gemini-test',
      workerBase: 'https://worker.example',
    });

    const longStep =
      'Agrega el ajo picado junto con las especias y mezcla despacio por dos minutos.\n' +
      'Cuando empiece a oler bien, incorpora el tomate triturado, baja el fuego y tapa la olla para que reduzca parejo sin pegarse al fondo.';
    const ok = await rt.speak(longStep);
    expect(ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
    );
    expect(rt.getEngineLabel()).toBe('Gemini (Aoede)');
    expect(events).toEqual(['pcm']);

    rt.dispose();
    closeCtx();
  });

  it('falls back strictly along providerOrder: Fish -> Gemini -> Device', async () => {
    const events: string[] = [];
    const { closeCtx } = setupFakeAudio(events);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json({ message: 'Rate limited' }, { status: 429 }))
      .mockResolvedValueOnce(Response.json({ message: 'Overloaded' }, { status: 503 }));
    globalThis.fetch = fetchMock as typeof fetch;

    const rt = createNarrationVoiceRuntime({
      voiceSettings: {
        provider: 'fish',
        providerOrder: ['fish', 'gemini', 'device'],
        fishApiKey: 'sk-fish-1',
        fishModel: 's3-pro',
        geminiVoice: 'Kore',
        geminiFallback: true,
        speed: 1,
      },
      geminiApiKey: 'sk-gemini-1',
      workerBase: 'https://worker.example',
    });

    const ok = await rt.speak('Arroz. Terminó el tiempo. Revisa el punto.');
    expect(ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe('https://worker.example/api/v1/voice/fish');
    expect(String(fetchMock.mock.calls[1]?.[0])).toBe(
      'https://generativelanguage.googleapis.com/v1beta/interactions',
    );
    expect(events).toEqual(['device:Arroz. Terminó el tiempo. Revisa el punto.']);
    expect(rt.getEngineLabel()).toBe('Voz del dispositivo (respaldo)');

    rt.dispose();
    closeCtx();
  });

  it('uses Device first when providerOrder puts device first, and falls back to Gemini if no local Spanish voice exists', async () => {
    const events: string[] = [];
    const { closeCtx } = setupFakeAudio(events, { hasSpanishDeviceVoice: true });
    const fetchMock = vi.fn();
    globalThis.fetch = fetchMock as typeof fetch;

    const rtDevice = createNarrationVoiceRuntime({
      voiceSettings: {
        provider: 'device',
        providerOrder: ['device', 'gemini', 'fish'],
        fishApiKey: 'sk-fish-1',
        fishModel: 's3-pro',
        geminiVoice: 'Kore',
        geminiFallback: true,
        speed: 1,
      },
      geminiApiKey: 'sk-gemini-1',
      workerBase: 'https://worker.example',
    });

    await rtDevice.speak('Revuelve la salsa.');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(events).toEqual(['device:Revuelve la salsa.']);
    rtDevice.dispose();
    closeCtx();

    const events2: string[] = [];
    const { closeCtx: closeCtx2 } = setupFakeAudio(events2, { hasSpanishDeviceVoice: false });
    const fakeB64 = btoa(String.fromCharCode(...new Uint8Array(128).fill(5)));
    const fetchMock2 = vi.fn().mockResolvedValue(
      Response.json({
        steps: [
          {
            type: 'model_output',
            content: [{ type: 'audio', data: fakeB64, mime_type: 'audio/l16' }],
          },
        ],
      }),
    );
    globalThis.fetch = fetchMock2 as typeof fetch;

    const rtFallback = createNarrationVoiceRuntime({
      voiceSettings: {
        provider: 'device',
        providerOrder: ['device', 'gemini', 'fish'],
        fishApiKey: 'sk-fish-1',
        fishModel: 's3-pro',
        geminiVoice: 'Kore',
        geminiFallback: true,
        speed: 1,
      },
      geminiApiKey: 'sk-gemini-1',
      workerBase: 'https://worker.example',
    });

    const ok2 = await rtFallback.speak('Revuelve la salsa.');
    expect(ok2).toBe(true);
    expect(fetchMock2).toHaveBeenCalledTimes(1);
    expect(rtFallback.getEngineLabel()).toBe('Gemini (Kore)');
    expect(events2).toEqual(['pcm']);
    rtFallback.dispose();
    closeCtx2();
  });

  it('falls back to the next provider when primary exceeds liveTimeoutMs', async () => {
    const events: string[] = [];
    const { closeCtx } = setupFakeAudio(events);
    globalThis.fetch = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('Aborted', 'AbortError')),
          );
        }),
    ) as typeof fetch;

    const rt = createNarrationVoiceRuntime({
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

    const ok = await rt.speak('Baja el fuego.');
    expect(ok).toBe(true);
    expect(events).toEqual(['device:Baja el fuego.']);
    rt.dispose();
    closeCtx();
  });

  it('prefetches upcoming text using primary cloud provider so playback hits cache', async () => {
    const events: string[] = [];
    const { closeCtx } = setupFakeAudio(events);
    const fetchMock = vi.fn().mockResolvedValue(new Response(new Uint8Array(128).fill(4)));
    globalThis.fetch = fetchMock as typeof fetch;

    const rt = createNarrationVoiceRuntime({
      voiceSettings: {
        provider: 'fish',
        providerOrder: ['fish', 'device'],
        fishApiKey: 'sk-fish',
        fishModel: 's3-pro-free',
        geminiVoice: 'Kore',
        geminiFallback: false,
        speed: 1,
      },
      workerBase: 'https://worker.example',
    });

    rt.prefetch(['Paso siguiente. Sirve caliente.']);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await new Promise((r) => setTimeout(r, 30));

    await rt.speak('Paso siguiente. Sirve caliente.');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['pcm']);
    rt.dispose();
    closeCtx();
  });
});

describe('cook-voice-prefs', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubStorage() {
    const map = new Map<string, string>();
    const dispatchEvent = vi.fn();
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => map.get(k) ?? null,
        setItem: (k: string, v: string) => {
          map.set(k, v);
        },
        removeItem: (k: string) => {
          map.delete(k);
        },
      },
      dispatchEvent,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    return { map, dispatchEvent };
  }

  it('clamps volume and defaults missing booleans cleanly', () => {
    expect(normalizeCookVoicePrefs({ volume: 2.5 })).toEqual({
      ...DEFAULT_COOK_VOICE_PREFS,
      volume: 1,
    });
    expect(normalizeCookVoicePrefs({ volume: -0.4, narrateSteps: false })).toEqual({
      ...DEFAULT_COOK_VOICE_PREFS,
      volume: 0,
      narrateSteps: false,
    });
    expect(normalizeCookVoicePrefs(null)).toEqual(DEFAULT_COOK_VOICE_PREFS);
  });

  it('falls back to legacy cook-voice-enabled key and keeps it in sync on save', () => {
    const { map, dispatchEvent } = stubStorage();
    map.set(COOK_VOICE_LEGACY_ENABLED_KEY, '0');
    expect(loadCookVoicePrefs()).toEqual({ ...DEFAULT_COOK_VOICE_PREFS, enabled: false });

    saveCookVoicePrefs({
      enabled: true,
      narrateSteps: false,
      timerAlerts: true,
      prefetchNextStep: false,
      volume: 0.7,
    });
    expect(map.get(COOK_VOICE_LEGACY_ENABLED_KEY)).toBe('1');
    expect(JSON.parse(map.get(COOK_VOICE_PREFS_KEY) ?? '{}')).toEqual({
      enabled: true,
      narrateSteps: false,
      timerAlerts: true,
      prefetchNextStep: false,
      volume: 0.7,
    });
    expect(dispatchEvent).toHaveBeenCalledTimes(1);
    expect(loadCookVoicePrefs()).toEqual({
      enabled: true,
      narrateSteps: false,
      timerAlerts: true,
      prefetchNextStep: false,
      volume: 0.7,
    });
  });
});
