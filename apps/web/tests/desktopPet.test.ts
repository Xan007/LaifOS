import 'fake-indexeddb/auto';
import { VaultManager, IndexedDbVaultAdapter } from '@laifos/core';
import { EntityProfile } from '@laifos/entities';
import { expect, it, vi } from 'vitest';
import { desktopOwnsStage, visual, onPetLock } from '../src/features/entities/useDesktopPet';
it('selects a single stage for an unlocked desktop session', () => {
  expect(desktopOwnsStage('desktop', true, true)).toBe(true);
  for (const runtime of ['web', 'android']) expect(desktopOwnsStage(runtime, true, true)).toBe(false);
  expect(desktopOwnsStage('desktop', false, true)).toBe(false);
  expect(desktopOwnsStage('desktop', true, false)).toBe(false);
});
it('projects two visible profiles without project or storage references', async () => {
  const date = new Date(0).toISOString();
  const clip = {
    frameWidth: 256,
    frameHeight: 256,
    frameCount: 3,
    fps: 8,
    loop: true,
    spriteBlobId: 'private',
    projectBlobId: 'private',
  };
  const entities = await Promise.all(
    ['sm', 'lg'].map((scale) =>
      visual(
        EntityProfile.parse({
          id: scale,
          name: scale,
          scale,
          active: true,
          respectDespejar: true,
          autonomyLevel: 'balanced',
          dialogues: [],
          createdAt: date,
          updatedAt: date,
          clips: { idle: { ...clip, state: 'idle' }, wave: { ...clip, state: 'wave' } },
        }),
        async () => 'pixels',
      ),
    ),
  );
  expect(entities.map((p) => p.size)).toEqual(['sm', 'lg']);
  expect(entities.every((p) => p.spritesheet.length === 2)).toBe(true);
  expect(JSON.stringify(entities)).not.toContain('private');
});
it('drops cached pixels and requests teardown synchronously during lockVault', async () => {
  const manager = new VaultManager(new IndexedDbVaultAdapter(crypto.randomUUID()));
  await manager.createVault(crypto.randomUUID());
  const cache = new Map([['sheet', Promise.resolve('pixels')]]);
  const clear = vi.fn();
  const off = onPetLock(manager.getRepo().signal, cache, clear);
  manager.lockVault();
  expect(cache.size).toBe(0);
  expect(clear).toHaveBeenCalledOnce();
  off();
}, 30000);
