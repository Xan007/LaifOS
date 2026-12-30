// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_VOICE_SETTINGS, type RecipeStep, type ShoppingGroup, type StepDependencyStatus } from '@laifos/core';
import {
  bindVoiceCache,
  buildVoiceCacheKey,
  clearSessionAudio,
  clearVoiceAudioCache,
  DYNAMIC_ENCRYPTED_SLOT,
  getCachedClip,
  putCachedClip,
} from '../src/lib/voice-engine/audio-cache';
import { clearVoiceKeyPool } from '../src/lib/voice-engine/key-pool';
import { COOK_VOICE_PREFS_KEY, saveCookVoicePrefs, DEFAULT_COOK_VOICE_PREFS } from '../src/lib/voice-engine/cook-voice-prefs';
import { createNarrationVoiceRuntime } from '../src/lib/voice-engine/voice-runtime';
import { buildRecipePrefetchLines, useCookVoice, useStepNarration } from '../src/features/compras/cook/useCookVoice';
import { RecipeDetail } from '../src/features/compras/RecipeDetail';
import { VaultVoiceContext, type VaultVoiceConfig } from '../src/features/vault/VaultVoiceContext';

interface StoredRecord {
  key: string;
  pcm?: ArrayBuffer;
  encrypted?: unknown;
  size?: number;
  lastUsedAt: number;
}

function createFakeIndexedDB() {
  const store = new Map<string, StoredRecord>();

  function makeReq<T>(run: () => T) {
    const req: {
      result?: T;
      onsuccess: ((ev: Event) => void) | null;
      onerror: ((ev: Event) => void) | null;
      onupgradeneeded?: ((ev: Event) => void) | null;
      onblocked?: ((ev: Event) => void) | null;
    } = { onsuccess: null, onerror: null };
    queueMicrotask(() => {
      req.result = run();
      req.onsuccess?.(new Event('success'));
    });
    return req;
  }

  const fakeIdb = {
    open: () => {
      const txListeners: Array<() => void> = [];
      const db = {
        objectStoreNames: { contains: () => true },
        deleteObjectStore: () => {},
        createObjectStore: () => ({ createIndex: () => {} }),
        close: () => {},
        onversionchange: null as (() => void) | null,
        transaction: () => {
          const tx = {
            oncomplete: null as (() => void) | null,
            onabort: null as (() => void) | null,
            onerror: null as (() => void) | null,
            objectStore: () => ({
              get: (k: string) => makeReq(() => store.get(k)),
              put: (rec: StoredRecord) => {
                store.set(rec.key, rec);
                return makeReq(() => rec.key);
              },
              count: () => makeReq(() => store.size),
              getAll: () => makeReq(() => Array.from(store.values())),
              delete: (k: string) => {
                store.delete(k);
                return makeReq(() => undefined);
              },
              clear: () => {
                store.clear();
                return makeReq(() => undefined);
              },
              index: () => ({
                openKeyCursor: () => makeReq(() => null),
              }),
            }),
          };
          txListeners.push(() => tx.oncomplete?.());
          queueMicrotask(() => tx.oncomplete?.());
          return tx;
        },
      };
      const req = {
        result: db,
        onsuccess: null as (() => void) | null,
        onerror: null as (() => void) | null,
        onupgradeneeded: null as (() => void) | null,
        onblocked: null as (() => void) | null,
      };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };

  return { store, fakeIdb };
}

function makeFakeAudioContext() {
  const started: string[] = [];
  class FakeAudioContext {
    state = 'running';
    currentTime = 0;
    destination = {};
    resume = vi.fn(async () => {});
    createGain = () => ({ gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() });
    createBuffer = (_ch: number, len: number) => ({ length: len, duration: 0.01, copyToChannel: vi.fn() });
    createBufferSource = () => ({
      buffer: null,
      playbackRate: { value: 1 },
      connect: vi.fn(),
      disconnect: vi.fn(),
      start: () => {
        started.push('audio');
      },
      stop: vi.fn(),
      onended: null as (() => void) | null,
    });
  }
  return { FakeAudioContext, started };
}

function makeGeminiAudioResponse(fill = 7): Response {
  const fakePcm = new Uint8Array(128).fill(fill);
  const fakeB64 = btoa(String.fromCharCode(...fakePcm));
  return Response.json({
    steps: [
      {
        type: 'model_output',
        content: [{ type: 'audio', data: fakeB64, mime_type: 'audio/l16' }],
      },
    ],
  });
}

function extractGeminiText(init: RequestInit): string {
  const body = JSON.parse(String(init.body)) as {
    input?: Array<{ content?: Array<{ text?: string }> }>;
  };
  return body.input?.[0]?.content?.[0]?.text ?? '';
}

async function generateTestKey(): Promise<CryptoKey> {
  return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

describe('cook voice caching and narration', () => {
  const originalFetch = globalThis.fetch;
  let root: Root;
  let fakeDb: ReturnType<typeof createFakeIndexedDB>;

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    localStorage.clear();
    clearVoiceKeyPool();
    bindVoiceCache(undefined);
    fakeDb = createFakeIndexedDB();
    vi.stubGlobal('indexedDB', fakeDb.fakeIdb);
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    const container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    document.body.replaceChildren();
    vi.useRealTimers();
    bindVoiceCache(undefined);
    await clearVoiceAudioCache();
    globalThis.fetch = originalFetch;
    clearVoiceKeyPool();
    localStorage.clear();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('encrypts dynamic recipe clips in IndexedDB with an opaque hashed key and never writes when locked', async () => {
    const recipeText = 'Dora los cubos de pechuga durante cuatro minutos.';
    const cacheKey = buildVoiceCacheKey('gemini', 'Kore', recipeText);
    const sample = new Uint8Array(128).fill(11);

    // Locked vault: must not persist dynamic clips to IDB.
    await putCachedClip(cacheKey, sample, DYNAMIC_ENCRYPTED_SLOT);
    expect(fakeDb.store.size).toBe(0);

    // Unlocked vault: persists encrypted record under private:dyn:<sha256>.
    const key = await generateTestKey();
    bindVoiceCache(key);
    await putCachedClip(cacheKey, sample, DYNAMIC_ENCRYPTED_SLOT);
    expect(fakeDb.store.size).toBe(1);

    const [[slotKey, rec]] = Array.from(fakeDb.store.entries());
    expect(slotKey).toMatch(/^private:dyn:[0-9a-f]{64}$/);
    expect(slotKey.toLowerCase()).not.toContain('pechuga');
    expect(rec.pcm).toBeUndefined();
    expect(rec.encrypted).toBeDefined();
    expect(JSON.stringify(rec)).not.toContain('pechuga');

    // Wiping L1 RAM still resolves exact PCM from encrypted IDB.
    clearSessionAudio();
    const loaded = await getCachedClip(cacheKey, false, DYNAMIC_ENCRYPTED_SLOT);
    expect(loaded).not.toBeNull();
    expect(loaded?.byteLength).toBe(128);
    expect(loaded?.[0]).toBe(11);
  });

  it('replays prefetched dynamic narration from encrypted IDB across runtimes and preserves prefetch on interrupt()', async () => {
    const key = await generateTestKey();
    bindVoiceCache(key);
    const { FakeAudioContext, started } = makeFakeAudioContext();
    vi.stubGlobal('AudioContext', FakeAudioContext);
    Object.defineProperty(window, 'AudioContext', { value: FakeAudioContext, configurable: true });

    const stepText = 'Calienta dos litros de agua tapada hasta que hierva.';
    const fetchMock = vi.fn().mockImplementation(async () => makeGeminiAudioResponse(9));
    globalThis.fetch = fetchMock as typeof fetch;

    const voiceSettings = {
      ...DEFAULT_VOICE_SETTINGS,
      provider: 'gemini' as const,
      providerOrder: ['gemini' as const, 'device' as const],
      geminiVoice: 'Kore',
    };

    const rt1 = createNarrationVoiceRuntime({
      voiceSettings,
      geminiApiKey: 'sk-test-gemini',
      workerBase: '',
    });
    rt1.prefetch([stepText]);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await vi.waitFor(() => expect(fakeDb.store.size).toBe(1));
    rt1.dispose();

    // Simulate page reload: wipe L1 RAM while keeping encrypted IDB.
    clearSessionAudio();
    const rt2 = createNarrationVoiceRuntime({
      voiceSettings,
      geminiApiKey: 'sk-test-gemini',
      workerBase: '',
    });
    await rt2.speak(stepText, { priority: 'normal' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(started.length).toBe(1);
    rt2.dispose();

    // interrupt() must NOT abort an in-flight prefetch, whereas stop() MUST abort it.
    let prefetchSignal: AbortSignal | undefined;
    const hangingFetch = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) => {
        prefetchSignal = init.signal ?? undefined;
        return new Promise<Response>(() => {});
      },
    );
    globalThis.fetch = hangingFetch as typeof fetch;

    const rt3 = createNarrationVoiceRuntime({
      voiceSettings,
      geminiApiKey: 'sk-test-gemini',
      workerBase: '',
    });
    rt3.prefetch(['Paso pendiente largo.']);
    await vi.waitFor(() => expect(hangingFetch).toHaveBeenCalledTimes(1));
    rt3.interrupt();
    expect(prefetchSignal?.aborted).toBe(false);
    rt3.stop();
    expect(prefetchSignal?.aborted).toBe(true);
    rt3.dispose();
  });

  it('reads only step text without prepending track label and builds ordered prefetch lines', () => {
    const steps: RecipeStep[] = [
      { id: 's1', text: 'Pon agua a hervir.', track: 'olla' },
      { id: 's2', text: 'Dora los cubos de pollo.', track: 'sarten' },
      { id: 's3', text: 'Mezcla la salsa.', track: 'sarten' },
    ];
    expect(buildRecipePrefetchLines(steps, 1)).toEqual([
      'Dora los cubos de pollo.',
      'Mezcla la salsa.',
      'Pon agua a hervir.',
    ]);
  });

  it('does not prepend track.label in useStepNarration and preserves prefetch when advancing steps', async () => {
    vi.useFakeTimers();
    const key = await generateTestKey();
    bindVoiceCache(key);

    const spokenTexts: string[] = [];
    let prefetchAbortCount = 0;
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      const text = extractGeminiText(init);
      if (text) spokenTexts.push(text);
      init.signal?.addEventListener('abort', () => {
        prefetchAbortCount += 1;
      });
      await new Promise<void>((r) => setTimeout(r, 40));
      return makeGeminiAudioResponse(5);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const { FakeAudioContext } = makeFakeAudioContext();
    vi.stubGlobal('AudioContext', FakeAudioContext);
    Object.defineProperty(window, 'AudioContext', { value: FakeAudioContext, configurable: true });

    const steps: RecipeStep[] = [
      { id: 's1', text: 'Dora los cubos de pollo.', track: 'sarten' },
      { id: 's2', text: 'Cocina la pasta al dente.', track: 'olla' },
    ];

    function Harness({ index }: { index: number }) {
      const voice = useCookVoice({ active: true, locked: false });
      const dep: StepDependencyStatus = { ready: true, completedLabels: [], waiting: [] };
      useStepNarration(voice, steps[index], dep, buildRecipePrefetchLines(steps, index + 1));
      return null;
    }

    const vaultVoice: VaultVoiceConfig = {
      voiceSettings: {
        ...DEFAULT_VOICE_SETTINGS,
        provider: 'gemini',
        providerOrder: ['gemini', 'device'],
        geminiVoice: 'Kore',
      },
      geminiApiKey: 'sk-test-gemini',
    };

    await act(async () => {
      root.render(
        <VaultVoiceContext.Provider value={vaultVoice}>
          <Harness index={0} />
        </VaultVoiceContext.Provider>,
      );
    });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });

    expect(spokenTexts.some((t) => t.includes('Dora los cubos de pollo.'))).toBe(true);
    expect(spokenTexts.some((t) => /sart[eé]n/i.test(t))).toBe(false);

    // Trigger prefetch for step 2, then advance immediately while prefetch is running.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(270);
    });
    expect(prefetchAbortCount).toBe(0);

    await act(async () => {
      root.render(
        <VaultVoiceContext.Provider value={vaultVoice}>
          <Harness index={1} />
        </VaultVoiceContext.Provider>,
      );
      await vi.advanceTimersByTimeAsync(200);
    });

    expect(spokenTexts.some((t) => /olla/i.test(t))).toBe(false);
    expect(spokenTexts.some((t) => t.includes('Cocina la pasta al dente.'))).toBe(true);
  });

  it('precaches all recipe steps after 1 s in RecipeDetail without duplicating on ingredient toggle', async () => {
    vi.useFakeTimers();
    const key = await generateTestKey();
    bindVoiceCache(key);

    const requestedInputs: string[] = [];
    const fetchMock = vi.fn().mockImplementation(async (_url: string, init: RequestInit) => {
      const text = extractGeminiText(init);
      if (text) requestedInputs.push(text);
      return makeGeminiAudioResponse(3);
    });
    globalThis.fetch = fetchMock as typeof fetch;

    const group: ShoppingGroup = {
      id: 'pasta-1',
      name: 'Pasta con pollo',
      kind: 'recipe',
      items: [
        { name: 'Pechuga', quantity: 500, unit: 'g', category: 'proteina' },
        { name: 'Pasta', quantity: 250, unit: 'g', category: 'despensa' },
      ],
      tracks: [
        { id: 'olla', label: 'Olla', color: 'sky' },
        { id: 'sarten', label: 'Sartén', color: 'amber' },
      ],
      steps: [
        { id: 's1', text: 'Calienta el agua.', track: 'olla' },
        { id: 's2', text: 'Dora el pollo.', track: 'sarten' },
      ],
    };

    const vaultVoice: VaultVoiceConfig = {
      voiceSettings: {
        ...DEFAULT_VOICE_SETTINGS,
        provider: 'gemini',
        providerOrder: ['gemini', 'device'],
        geminiVoice: 'Kore',
      },
      geminiApiKey: 'sk-test-gemini',
    };

    const baseProps = {
      data: { list: { items: [] }, book: [] },
      prefs: {
        currency: 'COP' as const,
        preferredStore: 'exito' as const,
        careAboutSodium: false,
      },
      save: async () => true,
      group,
      edit: () => {},
      loaded: () => {},
    };

    // 1. Unmounting before 1 s must trigger 0 fetch calls.
    await act(async () => {
      root.render(
        <VaultVoiceContext.Provider value={vaultVoice}>
          <RecipeDetail {...baseProps} />
        </VaultVoiceContext.Provider>,
      );
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    await act(async () => {
      root.render(null);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500);
    });
    expect(fetchMock).toHaveBeenCalledTimes(0);

    // 2. Staying mounted past 1 s prefetches all steps without track prefixes.
    await act(async () => {
      root.render(
        <VaultVoiceContext.Provider value={vaultVoice}>
          <RecipeDetail {...baseProps} />
        </VaultVoiceContext.Provider>,
      );
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(requestedInputs.some((t) => t.includes('Calienta el agua.'))).toBe(true);
    expect(requestedInputs.some((t) => t.includes('Dora el pollo.'))).toBe(true);
    expect(requestedInputs.every((t) => !/olla|sart[eé]n/i.test(t))).toBe(true);

    // 3. Toggling an ingredient must not duplicate prefetch requests.
    const ingButton = Array.from(document.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Pechuga'),
    );
    expect(ingButton).toBeTruthy();
    await act(async () => {
      ingButton?.click();
      await vi.advanceTimersByTimeAsync(1200);
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // 4. Disabled cook voice / narrateSteps must trigger 0 fetch calls.
    fetchMock.mockClear();
    saveCookVoicePrefs({ ...DEFAULT_COOK_VOICE_PREFS, narrateSteps: false });
    await act(async () => {
      root.render(
        <VaultVoiceContext.Provider value={vaultVoice}>
          <RecipeDetail {...baseProps} group={{ ...group, id: 'pasta-2' }} />
        </VaultVoiceContext.Provider>,
      );
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1200);
    });
    expect(fetchMock).toHaveBeenCalledTimes(0);
    localStorage.removeItem(COOK_VOICE_PREFS_KEY);
  });
});
