import "fake-indexeddb/auto";
import { afterEach, expect, it } from "vitest";
import type { Argon2idParams } from "@laifos/crypto";
import {
  createOptionalStarterLibrary, exportVaultBackup, importVaultBackup, IndexedDbVaultAdapter, VaultManager,
  journalEntrySchema, thoughtSchema, habitSchema, habitLogSchema, calisthenicsExerciseSchema,
  workoutTemplateSchema, workoutSessionSchema, shoppingGroupSchema, priceBookSchema, shoppingListSchema,
} from "../src/index.ts";

const FAST_KDF: Argon2idParams = {
  v: 1,
  alg: "argon2id",
  memorySize: 1024,
  iterations: 1,
  parallelism: 1,
};

const NOW = "2026-12-20T06:00:00.000Z";
const adapters: IndexedDbVaultAdapter[] = [];

function createAdapter(suffix: string): IndexedDbVaultAdapter {
  const adapter = new IndexedDbVaultAdapter(`laifos-backup-${suffix}-${crypto.randomUUID()}`);
  adapters.push(adapter);
  return adapter;
}

afterEach(async () => {
  for (const adapter of adapters.splice(0)) {
    await adapter.clearAll();
    await adapter.close();
  }
});


const options = { kdfParams: FAST_KDF };
const attachments = [
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==',
];

async function seed(manager: VaultManager) {
  const repo = manager.getRepo();
  const stamps = { createdAt: NOW, updatedAt: NOW };
  const title = 'Prueba de integridad';
  await repo.put('journal_entry', journalEntrySchema, journalEntrySchema.parse({
    ...stamps, id:'journal', title, emotions:['tranquilidad'], toReread:false,
    content: { plainText:title, doc: { type:'doc', content:[
      {type:'paragraph', content:[{type:'text',text:title}]},
      ...attachments.map(src => ({type:'image', attrs:{src}})),
    ] } },
  }));
  await repo.put('thought', thoughtSchema, thoughtSchema.parse({ ...stamps, id:'thought', title,
    body:'Texto', postscripts:[{id:'post',text:'Posdata completa',createdAt:NOW}] }));
  await repo.put('habit', habitSchema, habitSchema.parse({ ...stamps,id:'tree',name:'Leer',type:'positive',
    schedule:'free',pinnedToToday:true,paused:false,order:0,
    roots:[{id:'root',kind:'friction',text:'Tiempo',status:'active',createdAt:NOW}] }));
  await repo.put('habit_log', habitLogSchema, habitLogSchema.parse({ ...stamps,id:'leaf',habitId:'tree',
    leafType:'minimal',date:NOW.slice(0,10),positiveCount:1,negativeCount:0 }));
  const {templates, exercises} = createOptionalStarterLibrary(NOW);
  const template = workoutTemplateSchema.parse({...templates[0],warmupMode:'custom',
    customWarmup:[{id:'warm',name:'Movilidad',durationSeconds:30}]});
  for (const exercise of exercises) await repo.put('training_exercise',calisthenicsExerciseSchema,exercise);
  await repo.put('training_template',workoutTemplateSchema,template);
  await repo.put('training_session',workoutSessionSchema,workoutSessionSchema.parse({
    id:'session',templateId:template.id,templateName:template.name,warmedUp:true,startedAt:NOW,finishedAt:NOW,
    updatedAt:NOW,entries:[{exerciseId:exercises[0].id,sets:[{repsOrSec:8,completed:true}]}] }));
  const item = {id:'rice',name:'Arroz',quantity:2,estimatedPriceCop:4500};
  await repo.put('shopping_group',shoppingGroupSchema,shoppingGroupSchema.parse({ ...stamps,id:'recipe',
    name:'Almuerzo',kind:'recipe',items:[item],steps:[{id:'step',text:'Medir'}] }));
  await repo.put('price_book',priceBookSchema,priceBookSchema.parse({ ...stamps,id:'price',name:item.name,
    confirmedStorePriceCop:4500 }));
  await repo.put('shopping_list',shoppingListSchema,shoppingListSchema.parse({ ...stamps,id:'list',items:[item] }));
}

async function snapshot(manager: VaultManager) {
  const r = manager.getRepo();
  return Promise.all([
    r.list('journal_entry',journalEntrySchema), r.list('thought',thoughtSchema),
    r.list('habit',habitSchema), r.list('habit_log',habitLogSchema),
    r.list('training_exercise',calisthenicsExerciseSchema), r.list('training_template',workoutTemplateSchema),
    r.list('training_session',workoutSessionSchema), r.list('shopping_group',shoppingGroupSchema),
    r.list('price_book',priceBookSchema), r.list('shopping_list',shoppingListSchema),
  ]);
}

it('restores all ten populated collections and rejects damaged imports atomically',async () => {
  const secret = crypto.randomUUID();
  const source = new VaultManager(createAdapter('source'),options);
  await source.createVault(secret);
  await seed(source);
  const before = await snapshot(source);
  expect(before.map(rows=>rows.length)).toEqual([1,1,1,1,createOptionalStarterLibrary(NOW).exercises.length,1,1,1,1,1]);
  const bytes = await exportVaultBackup(source.getBackupContext());
  expect(new TextDecoder().decode(bytes)).not.toContain('Posdata completa');
  const corrupt = bytes.slice();
  corrupt[0] ^= 255;
  const target = createAdapter('target');
  const restored = new VaultManager(target,options);
  for (const [key, file] of [[crypto.randomUUID(),bytes],[secret,bytes.slice(0,bytes.length/2)],[secret,corrupt]] as const) {
    await expect(importVaultBackup(target,key,file,options)).rejects.toThrow();
    expect(await restored.hasVault()).toBe(false);
    expect(await snapshot(source)).toEqual(before);
  }
  await importVaultBackup(target,secret,bytes,options);
  await restored.unlockVault(secret);
  const after = await snapshot(restored);
  expect(after).toEqual(before);
  expect(after[1][0].postscripts?.[0].text).toBe('Posdata completa');
  for (const src of attachments) expect(JSON.stringify(after[0][0].content.doc)).toContain(src);
  await expect(importVaultBackup(target,secret,corrupt,options)).rejects.toThrow();
  expect(await snapshot(restored)).toEqual(before);
},30000);
