import { behaviors } from '@laifos/entities';
import { it, expect, vi } from 'vitest';
import { invoke } from '@tauri-apps/api/core';
import { createDesktopAdapter } from '../src/desktop-adapter.ts';
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async () => undefined) }));
it('sends all actors in one envelope and destroys the window on clear', async () => {
  const control = createDesktopAdapter().windowControl;
  const entities = ['one', 'two'].map((id) => ({
    id,
    name: id,
    size: 'md' as const,
    movementMode: 'wander' as const,
    autonomyLevel: 'quiet' as const,
    respectDespejar: true,
    sleeping: false,
    phrases: [],
    spritesheet: [],
  }));
  const payload = {
    entities,
    theme: { dark: true, hue: 12, aura: 40, intensity: 0 },
    options: behaviors.live,
    typing: false,
    clear: false,
  };
  await control.toggleDesktopPetOverlay(true);
  await control.syncDesktopPetVisual(payload);
  const surfaces = [{ kind: 'laifos_dom' as const, id: 1, left: 30, right: 130, top: 80, bottom: 180 }];
  await control.petDom?.(surfaces);
  expect(invoke).toHaveBeenCalledWith('pet_dom', { surfaces });
  await control.clearDesktopPetSession();
  expect(invoke).toHaveBeenNthCalledWith(2, 'sync_desktop_pet_visual', { payload });
  expect(invoke).toHaveBeenLastCalledWith('clear_desktop_pet_session', undefined);
});
