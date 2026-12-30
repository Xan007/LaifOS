// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it, vi } from 'vitest';
import { createOptionalStarterLibrary } from '@laifos/core';
import { ExerciseCatalogList } from '../src/features/training/ExerciseCatalogList';

afterEach(() => { vi.unstubAllGlobals(); });

it('opens one category at a time and restores it after a global search', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.createElement('div');
  document.body.appendChild(host);
  const root = createRoot(host);
  const { exercises } = createOptionalStarterLibrary(new Date().toISOString());
  const visible = () => Array.from(host.querySelectorAll('ul:not([hidden])'));
  const selectCategory = async (name: string) => {
    const button = host.querySelector<HTMLButtonElement>(`section[aria-label="${name}"] button`);
    expect(button).toBeTruthy();
    await act(async () => button!.click());
  };

  try {
    await act(async () => root.render(<ExerciseCatalogList exercises={exercises} onSelectExercise={vi.fn()} />));
    expect(visible()).toHaveLength(0);
    await selectCategory('Empuje');
    await selectCategory('Tirón');
    expect(visible()).toHaveLength(1);
    expect(visible()[0]?.parentElement?.getAttribute('aria-label')).toBe('Tirón');
    const input = host.querySelector('input')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'empuje');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(visible()[0]?.parentElement?.getAttribute('aria-label')).toBe('Empuje');
    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Limpiar búsqueda"]')!.click());
    expect(visible()).toHaveLength(1);
    expect(visible()[0]?.parentElement?.getAttribute('aria-label')).toBe('Tirón');
    expect(document.activeElement).toBe(input);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
