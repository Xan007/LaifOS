// @vitest-environment jsdom
import { act, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { defaultPresetForMode } from '@laifos/core';
import { TimerSetupSheet } from '../src/features/training/TimerSetupSheet';

vi.mock('@number-flow/react', () => ({
  default: ({ value }: { value: number }) => <span>{value}</span>,
  NumberFlowGroup: ({ children }: { children: ReactNode }) => <>{children}</>,
}));

vi.mock('../src/features/training/TrainingSheet', () => ({
  TrainingSheet: ({ children, footer }: { children: ReactNode; footer: ReactNode }) => <>{children}{footer}</>,
}));

it('edits a saved timer without starting it or changing its identity', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
  const root = createRoot(document.body.appendChild(document.createElement('div')));
  const now = new Date().toISOString();
  const saved = { id: 'saved', name: 'Series', config: defaultPresetForMode('tabata'), createdAt: now, updatedAt: now };
  const onSave = vi.fn();
  const onStart = vi.fn();
  try {
    await act(async () => root.render(<TimerSetupSheet savedTimers={[saved]} onStart={onStart}
      onSaveTimer={onSave} onDeleteTimer={vi.fn()} onClose={vi.fn()} />));
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Editar Series"]')!.click());
    await act(async () => document.querySelector<HTMLButtonElement>('[aria-label="Sumar Trabajo"]')!.click());
    const field = document.querySelector<HTMLInputElement>('[aria-label="Actividad"]')!;
    expect(field.value).toBe('Series');
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, 'Saltos');
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => Array.from(document.querySelectorAll('button')).find(el => el.textContent === 'Actualizar')!.click());
    expect(onStart).not.toHaveBeenCalled();
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      name: 'Saltos', id: saved.id, createdAt: now, config: { ...saved.config, workSeconds: saved.config.workSeconds + 5 },
    }));
  } finally {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
    document.body.replaceChildren();
  }
});
