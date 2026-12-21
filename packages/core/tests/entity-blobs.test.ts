import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { EntityProfile } from '@laifos/entities';
import { IndexedDbVaultAdapter, VaultManager, exportVaultBackup, importVaultBackup } from '../src/index.ts';
it('authenticates blobs by id, rotates, locks and restores editable projects', async () => {
  const kdfParams = { v: 1, alg: 'argon2id', memorySize: 1024, iterations: 1, parallelism: 1 } as const;
  const store = new IndexedDbVaultAdapter(crypto.randomUUID());
  const manager = new VaultManager(store, { kdfParams });
  await manager.createVault('test-password');
  const repo = manager.getRepo();
  const bytes = new TextEncoder().encode('private pixels');
  await repo.putBlob('sheet-id', bytes);
  const raw = await store.getBlob('sheet-id');
  expect(JSON.stringify(raw)).not.toContain('private pixels');
  await store.putBlob({ ...raw!, id: 'project-id' });
  await expect(repo.getBlob('project-id')).rejects.toThrow();
  await repo.putBlob('project-id', bytes);
  const now = new Date().toISOString();
  await repo.put('entity', EntityProfile, {
    id: 'test',
    name: 'secret name',
    active: true,
    movementMode: 'wander',
    scale: 'md',
    autonomyLevel: 'balanced',
    respectDespejar: true,
    clips: {
      idle: {
        state: 'idle',
        frameCount: 1,
        frameWidth: 256,
        frameHeight: 256,
        fps: 6,
        loop: true,
        spriteBlobId: 'sheet-id',
        projectBlobId: 'project-id',
      },
    },
    dialogues: [],
    createdAt: now,
    updatedAt: now,
  });
  expect(JSON.stringify(await store.getRecord('test'))).not.toContain('secret name');
  await manager.changePassword('test-password', 'test-password-new', { kdfParams });
  const held = await manager.getRepo().getBlob('sheet-id');
  const backup = await exportVaultBackup(manager.getBackupContext());
  manager.lockVault();
  expect(held.every((n) => n === 0)).toBe(true);
  await expect(repo.getBlob('sheet-id')).rejects.toThrow();
  await importVaultBackup(store, 'test-password-new', backup, { kdfParams });
  await manager.unlockVault('test-password-new');
  expect(await manager.getRepo().getBlob('project-id')).toEqual(bytes);
  expect(await manager.getRepo().list('entity', EntityProfile)).toHaveLength(1);
  manager.lockVault();
  await store.clearAll();
  await store.close();
}, 30000);

it.each([0, 1, 2, 3, 3.1])('preserves stores upgrading from variant %s', async variant => {
  const name = crypto.randomUUID();
  const legacy = variant === 3.1 ? 'encrypted_blobs' : variant === 3 ? 'sync_state' : 'vault_meta';
  function open(version: number) {
    return new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(name, version);
      request.onupgradeneeded = () => {
        const store = request.result.createObjectStore(legacy, legacy === 'encrypted_blobs' ? { keyPath: 'id' } : {});
        if (store.keyPath) store.put({ id: 'keep' });
        else store.put({ id: 'keep' }, 'keep');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  if (variant) (await open(Math.floor(variant))).close();
  const storage = new IndexedDbVaultAdapter(name);
  expect(await storage.listBlobIds()).toEqual(variant === 3.1 ? ['keep'] : []);
  await storage.close();
  const db = await open(4);
  expect(Array.from(db.objectStoreNames)).toEqual([
    'encrypted_blobs', 'encrypted_records', 'offline_queue', 'sync_outbox', 'sync_state', 'vault_meta',
  ]);
  if (variant) {
    const req = db.transaction(legacy).objectStore(legacy).get('keep');
    await new Promise<void>(resolve => { req.onsuccess = () => resolve(); });
    expect(req.result).toEqual({ id: 'keep' });
  }
  db.close();
});
