// @vitest-environment jsdom
import { createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CHUNK_RECOVERY_KEY,
  RECOVERY_COOLDOWN_MS,
  isChunkLoadError,
  tryAutoRecoverChunkError,
} from './chunkRecovery';
import { AppErrorBoundary } from '../components/ui/AppErrorBoundary';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

function ThrowingChild({ message }: { message: string }): never {
  throw new Error(message);
}

describe('chunkRecovery', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = '';
    window.sessionStorage.clear();
  });

  it('detects dynamic import and chunk load errors', () => {
    expect(isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /assets/VaultAppShell-abc.js'))).toBe(true);
    expect(isChunkLoadError(new Error('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/index.css'))).toBe(true);
    expect(isChunkLoadError(Object.assign(new Error('boom'), { name: 'ChunkLoadError' }))).toBe(true);
    expect(isChunkLoadError('Failed to load module script: expected a JavaScript-or-Wasm module script')).toBe(true);
    expect(isChunkLoadError(new Error('Cannot read properties of undefined (reading "id")'))).toBe(false);
    expect(isChunkLoadError(null)).toBe(false);
  });

  it('auto-recovers once and respects the cooldown window', () => {
    const storage = createMemoryStorage();
    const onRecover = vi.fn();
    const chunkError = new TypeError('Failed to fetch dynamically imported module: /assets/chunk.js');

    expect(tryAutoRecoverChunkError(chunkError, { now: 1000, storage, onRecover })).toBe(true);
    expect(onRecover).toHaveBeenCalledTimes(1);
    expect(storage.getItem(CHUNK_RECOVERY_KEY)).toBe('1000');

    expect(tryAutoRecoverChunkError(chunkError, { now: 1000 + 5_000, storage, onRecover })).toBe(false);
    expect(onRecover).toHaveBeenCalledTimes(1);

    expect(
      tryAutoRecoverChunkError(chunkError, {
        now: 1000 + RECOVERY_COOLDOWN_MS + 1,
        storage,
        onRecover,
      }),
    ).toBe(true);
    expect(onRecover).toHaveBeenCalledTimes(2);
  });

  it('renders matte recovery UI with technical detail when a child throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);

    await act(async () => {
      root.render(
        createElement(
          AppErrorBoundary,
          null,
          createElement(ThrowingChild, { message: 'boom-render-failure' }),
        ),
      );
    });

    expect(container.textContent).toContain('Algo falló al abrir esta vista');
    expect(container.textContent).toContain('Recargar');
    expect(container.textContent).toContain('Limpiar caché y recargar');
    expect(container.textContent).toContain('Ver detalle técnico');
    expect(container.textContent).toContain('boom-render-failure');

    await act(async () => {
      root.unmount();
    });
  });
});
