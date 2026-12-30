// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import { Album, AlbumLink, type Page } from '../src/features/album/Album';

vi.mock('../src/features/album/Pages', () => ({
  default: ({ open }: { open: (page: Page) => void }) => (
    <button onClick={() => open('jar')}>Papelitos</button>
  ),
}));

it('opens above the workspace, goes back one level and restores focus and scrolling', async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  const host = document.body.appendChild(document.createElement('div'));
  const root = createRoot(host);
  const data = vi.fn(() => ({
    plans: [], entries: [], tasks: { list: [], write: vi.fn() }, leaves: 0, visit: vi.fn(),
  }));
  const escape = () => act(async () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  });
  try {
    await act(async () => root.render(<Album data={data}><AlbumLink page="room" /></Album>));
    expect(data).not.toHaveBeenCalled();
    const trigger = host.querySelector('button')!;
    trigger.focus();
    await act(async () => trigger.click());
    const screen = document.querySelector<HTMLElement>('.collection-screen')!;
    expect(screen.parentElement?.parentElement).toBe(document.body);
    expect(screen.getAttribute('aria-label')).toBe('Mi colección');
    expect(document.body.style.overflow).toBe('hidden');
    await act(async () => screen.querySelector<HTMLButtonElement>('.collection-content button')!.click());
    expect(screen.getAttribute('aria-label')).toBe('Mis papelitos');
    await escape();
    expect(screen.getAttribute('aria-label')).toBe('Mi colección');
    await escape();
    expect(screen.isConnected).toBe(false);
    expect(document.activeElement).toBe(trigger);
    expect(document.body.style.overflow).toBe('');
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
