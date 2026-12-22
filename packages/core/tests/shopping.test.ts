import 'fake-indexeddb/auto';
import { it, expect } from 'vitest';
import {
  getEffectivePrice,
  recordPrice,
  priceBookSchema,
  shoppingGroupSchema,
  mergeGroupsIntoShoppingList,
  computeShoppingSummary,
  finalizeShoppingTrip,
  classifySodium,
  activeId,
  VaultManager,
  IndexedDbVaultAdapter,
  vaultBackupPayloadSchema,
  exportVaultBackup,
  importVaultBackup,
  LaifOSActionRegistry,
  shoppingListSchema,
  type LaifosAgentContext,
} from '../src/index.ts';
it('normalizes legacy pack counts without multiplying price by weight', () => {
  const p = priceBookSchema.parse({
    id: 'fruit',
    name: 'Aguacate',
    unit: 'g',
    packageSize: 300,
    confirmedStorePriceCop: 3800,
  });
  const g = shoppingGroupSchema.parse({
    id: 'one',
    name: 'Fruta',
    items: [{ priceBookId: p.id, name: p.name, unit: 'g', quantity: 1 }],
  });
  const current = mergeGroupsIntoShoppingList([], [g], [p]);
  expect(current[0]).toMatchObject({ quantity: 1, unit: 'paq' });
  const next = mergeGroupsIntoShoppingList([{ ...current[0], unit: 'g' }], [g], [p]);
  expect(next).toHaveLength(1);
  expect(next[0]).toMatchObject({ quantity: 2, unit: 'paq' });
  expect(computeShoppingSummary(next).estimatedTotalCop).toBe(7600);
  const loose = shoppingGroupSchema.parse({
    id: 'two',
    name: 'Peso',
    items: [{ name: p.name, unit: 'g', quantity: 300 }],
  });
  const grams = mergeGroupsIntoShoppingList([], [loose], [p]);
  expect(grams[0]).toMatchObject({ quantity: 300, unit: 'g' });
  expect(computeShoppingSummary(grams).unpricedCount).toBe(1);
});
it('uses shelf prices and normalized package sizes, keeping twelve changes', () => {
  let p = priceBookSchema.parse({ id: 'a', name: 'Arroz', onlinePriceCop: 4200, packageSize: 500, unit: 'g' });
  expect(getEffectivePrice(p)).toEqual({ priceCop: 4200, source: 'web', pricePer100Unit: 840 });
  p = recordPrice(p, 4000, 'store');
  for (let i = 0; i < 20; i++) p = recordPrice(p, 5000 + i, 'web');
  expect(p.priceHistory).toHaveLength(12);
  expect(getEffectivePrice(p)).toEqual({ priceCop: 4000, source: 'store', pricePer100Unit: 800 });
  expect(getEffectivePrice({ ...p, unit: 'l', packageSize: 1 }).pricePer100Unit).toBe(400);
});
it('prioritizes concentration and handles missing values', () => {
  expect([120, 121, 299, 300].map((v) => classifySodium(v))).toEqual(['good', 'watch', 'watch', 'avoid']);
  expect(classifySodium(undefined, 140)).toBe('good');
  expect(classifySodium()).toBe('unknown');
  expect(classifySodium(300, 40)).toBe('avoid');
});
it('merges quantities, calculates partial budgets and preserves pending rows', () => {
  const g = shoppingGroupSchema.parse({
    id: 'a',
    name: 'A',
    items: [{ name: 'Pan', estimatedPriceCop: 2000 }, { name: 'Leche' }],
  });
  const items = mergeGroupsIntoShoppingList([], [g, g], []);
  expect(items).toHaveLength(2);
  items[0].inCart = true;
  items[0].confirmedPriceCop = 1800;
  expect(computeShoppingSummary(items, 3000)).toMatchObject({
    estimatedTotalCop: 3600,
    inCartTotalCop: 3600,
    overBudgetByCop: 600,
    checkedCount: 1,
    unpricedCount: 1,
  });
  const r = finalizeShoppingTrip({ id: activeId, items }, [], 'A', [g]);
  expect(r.book[0].confirmedStorePriceCop).toBe(1800);
  expect(r.list.items[0].name).toBe('Leche');
  expect(r.group?.id).toBe('a');
});
it('accepts collections from earlier archives', () => {
  expect(
    vaultBackupPayloadSchema.shape.collections.safeParse({
      journalEntries: [],
      journalTemplates: [],
      emotions: [],
      habits: [],
      habitLogs: [],
      plans: [],
      todos: [],
      phrases: [],
      boundaries: [],
      settings: null,
      chatThreads: [],
      chatMessages: [],
    }).success,
  ).toBe(true);
});
it('runs shopping tools with undo and restores an encrypted archive', async () => {
  const storage = new IndexedDbVaultAdapter(crypto.randomUUID());
  const kdfParams = { v: 1, alg: 'argon2id', memorySize: 1024, iterations: 1, parallelism: 1 } as const;
  const manager = new VaultManager(storage, { kdfParams });
  const password = crypto.randomUUID();
  await manager.createVault(password);
  const repo = manager.getRepo();
  const undos: Array<() => Promise<void>> = [];
  const ctx: LaifosAgentContext = {
    repo,
    remember: (f) => undos.push(f),
    changed: async () => {},
    ui: async () => {},
    signal: repo.signal,
    media: new Map(),
  };
  const run = (name: string, args: unknown) => LaifOSActionRegistry.find((t) => t.name === name)!.execute(args, ctx);
  await run('upsert_shopping_items', { items: [{ name: 'Avena' }] });
  await run('set_shopping_budget', { budgetCop: 20000 });
  await undos.pop()!();
  expect((await repo.get('shopping_list', shoppingListSchema, activeId))?.budgetCop).toBeUndefined();
  const backup = await exportVaultBackup(manager.getBackupContext());
  manager.lockVault();
  await storage.clearAll();
  await importVaultBackup(storage, password, backup, { kdfParams });
  await manager.unlockVault(password);
  expect((await manager.getRepo().get('shopping_list', shoppingListSchema, activeId))?.items[0].name).toBe('Avena');
  await storage.close();
}, 30000);
