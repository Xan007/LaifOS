import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { albumSceneSchema, exportVaultBackup, importVaultBackup, IndexedDbVaultAdapter, VaultManager, thoughtSchema } from '@laifos/core';
import { downloadBackup } from '../src/features/vault/downloadBackup';
import { formatVaultError } from '../src/features/vault/vaultErrors';

it('downloads a restorable encrypted file and explains rejected imports', async () => {
  const options = { kdfParams:{ v:1,alg:'argon2id',memorySize:1024,iterations:1,parallelism:1 } } as const;
  const source = new IndexedDbVaultAdapter(crypto.randomUUID());
  const target = new IndexedDbVaultAdapter(crypto.randomUUID());
  const manager = new VaultManager(source, options);
  const restored = new VaultManager(target, options);
  const key = crypto.randomUUID();
  const link = { href:'',download:'',click:vi.fn() };
  vi.stubGlobal('document',{ createElement:()=>link });
  const later = vi.fn();
  vi.stubGlobal('window',{setTimeout:later});
  try {
    await manager.createVault(key);
    const now = new Date().toISOString();
    const record = thoughtSchema.parse({id:'one',title:'Escrito',body:'Texto',createdAt:now,updatedAt:now,
      postscripts:[{id:'post',text:'Posdata',createdAt:now}]});
    await manager.getRepo().put('thought',thoughtSchema,record);
    const scene = albumSceneSchema.parse({id:'album-scene',background:'rain',updatedAt:now,
      stickers:[{id:'plant',src:'/stickers/potted-plant.jpg',x:25,y:60,width:25,angle:15,link:'plans'}]});
    await manager.getRepo().put('album_scene',albumSceneSchema,scene);
    downloadBackup(await exportVaultBackup(manager.getBackupContext()));
    expect(link.download).toMatch(/\.laifos$/);
    expect(link.click).toHaveBeenCalledOnce();
    const bytes = new Uint8Array(await (await fetch(link.href)).arrayBuffer());
    const corrupt = bytes.slice();
    corrupt[0] ^= 255;
    for (const [password, input, message] of [
      [crypto.randomUUID(),bytes,'La contraseña no coincide.'],
      [key,bytes.slice(0,20),'El archivo no parece ser un respaldo .laifos válido.'],
      [key,corrupt,'El archivo no parece ser un respaldo .laifos válido.'],
    ] as const) {
      const result = await importVaultBackup(target,password,input,options).catch(e=>formatVaultError(e));
      expect(result).toBe(message);
      expect(await restored.hasVault()).toBe(false);
    }
    await importVaultBackup(target,key,bytes,options);
    await restored.unlockVault(key);
    expect(await restored.getRepo().get('album_scene',albumSceneSchema,'album-scene')).toEqual(scene);
    expect(await restored.getRepo().list('thought',thoughtSchema)).toEqual([record]);
  } finally {
    later.mock.calls[0]?.[0]();
    vi.unstubAllGlobals();
    for (const storage of [source,target]) {
      await storage.clearAll();
      await storage.close();
    }
  }
});
