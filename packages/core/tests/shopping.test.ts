import 'fake-indexeddb/auto';
import { it, expect } from 'vitest';
import {
  getEffectivePrice,
  recordPrice,
  priceBookSchema,
  shoppingGroupSchema,
  shoppingItemSchema,
  mergeGroupsIntoShoppingList,
  computeShoppingSummary,
  computeShoppingItemTotalCop,
  calculateGroupTotalCop,
  finalizeShoppingTrip,
  upsertPriceBookFromItem,
  createGroupFromItems,
  parseRecipeOrPromptToShoppingItems,
  inferShoppingAisle,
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

it('supports recipe groups with steps, scaling, excludeNames, and legacy compatibility', () => {
  const recipe = shoppingGroupSchema.parse({
    id: 'alfredo',
    name: 'Pasta Alfredo',
    kind: 'recipe',
    servings: 2,
    prepMinutes: 25,
    steps: [
      { id: 'st-1', text: 'Cocina la pasta al dente.', durationMinutes: 10 },
      { id: 'st-2', text: 'Mezcla con crema y queso.', tip: 'Fuego bajo' },
    ],
    items: [
      { name: 'Pasta fettuccine', quantity: 1, unit: 'paq', estimatedPriceCop: 6392, plu: '123456' },
      { name: 'Sal', quantity: 1, unit: 'und', estimatedPriceCop: 1500 },
    ],
  });
  expect(recipe.steps).toHaveLength(2);
  const merged = mergeGroupsIntoShoppingList([], [recipe], [], { scale: 2, excludeNames: ['sal'] });
  expect(merged).toHaveLength(1);
  expect(merged[0]).toMatchObject({
    name: 'Pasta fettuccine',
    quantity: 2,
    plu: '123456',
    groupId: 'alfredo',
    groupName: 'Pasta Alfredo',
    priceSource: 'web',
  });
  // Legacy group without kind/steps still parses cleanly
  expect(shoppingGroupSchema.parse({ id: 'old', name: 'Viejo', items: [{ name: 'Leche' }] }).kind).toBeUndefined();
});

it('auto-caches PriceBook while strictly preserving confirmedStorePriceCop over onlinePriceCop', () => {
  const first = upsertPriceBookFromItem([], {
    name: 'Crema de leche',
    store: 'exito',
    aisle: 'lacteos',
    plu: '998877',
    estimatedPriceCop: 6392,
    listPriceCop: 7990,
  });
  expect(first.entry).toMatchObject({ onlinePriceCop: 6392, listPriceCop: 7990, plu: '998877' });
  expect(getEffectivePrice(first.entry!).source).toBe('web');

  const confirmed = upsertPriceBookFromItem(first.book, first.entry!, { source: 'store', priceCop: 6100 });
  expect(confirmed.entry!.confirmedStorePriceCop).toBe(6100);
  expect(getEffectivePrice(confirmed.entry!)).toMatchObject({ priceCop: 6100, source: 'store' });

  const webRefresh = upsertPriceBookFromItem(confirmed.book, {
    name: 'Crema de leche',
    store: 'exito',
    estimatedPriceCop: 6800,
  });
  expect(webRefresh.entry!.onlinePriceCop).toBe(6800);
  expect(webRefresh.entry!.confirmedStorePriceCop).toBe(6100);
  expect(getEffectivePrice(webRefresh.entry!)).toMatchObject({ priceCop: 6100, source: 'store' });
});

it('creates deduplicated groups from current shopping list items', () => {
  const items = mergeGroupsIntoShoppingList(
    [],
    [
      {
        id: 'g1',
        name: 'Lista',
        items: [
          { name: 'Tomate', quantity: 2, unit: 'und', aisle: 'frutas_verduras', estimatedPriceCop: 1200 },
          { name: 'Cebolla', quantity: 1, unit: 'und', aisle: 'frutas_verduras', estimatedPriceCop: 900 },
        ],
      },
    ],
    [],
  );
  const duplicated = [...items, { ...items[0], id: crypto.randomUUID(), quantity: 3 }];
  const grouped = createGroupFromItems(duplicated, { name: 'Sofrito', kind: 'group' });
  expect(grouped.items).toHaveLength(2);
  expect(grouped.items.find((i) => i.name === 'Tomate')?.quantity).toBe(5);
});

it('calculates accurate group and recipe totals across unit mismatches and active list fallback without false $0', () => {
  const book = [
    priceBookSchema.parse({
      id: 'pasta-1',
      name: 'Pasta espagueti',
      unit: 'g',
      packageSize: 500,
      onlinePriceCop: 4800,
    }),
    priceBookSchema.parse({
      id: 'cerdo-1',
      name: 'Cerdo en trozos',
      unit: 'g',
      packageSize: 500,
      confirmedStorePriceCop: 14500,
    }),
  ];
  const activeListItems = [
    shoppingItemSchema.parse({
      id: 'li-tomate',
      name: 'Tomate chonto',
      quantity: 2,
      unit: 'und',
      estimatedPriceCop: 1200,
      priceSource: 'web',
    }),
  ];

  // Recipe uses grams (250g -> 1 pack of 500g) and an item whose price only exists in activeListItems
  const recipe = shoppingGroupSchema.parse({
    id: 'pasta-cerdo',
    name: 'Pasta con cerdo',
    kind: 'recipe',
    steps: [{ id: 's1', text: 'Sofríe el cerdo.' }],
    items: [
      { name: 'Pasta espagueti', quantity: 250, unit: 'g' },
      { name: 'Cerdo en trozos', quantity: 500, unit: 'g' },
      { name: 'Tomate chonto', quantity: 3, unit: 'und' },
    ],
  });

  // 1 pack pasta (4800) + 1 pack cerdo (14500) + 3 * 1200 tomate (3600) = 22900
  expect(calculateGroupTotalCop(recipe, book, activeListItems)).toBe(22900);

  // Truly unpriced group returns 0 so UI omits price instead of displaying $0
  const unpriced = shoppingGroupSchema.parse({
    id: 'empty-price',
    name: 'Básicos sin precio',
    items: [{ name: 'Especia rara', quantity: 1, unit: 'und' }],
  });
  expect(calculateGroupTotalCop(unpriced, book, activeListItems)).toBe(0);
});

it('never multiplies package weight in grams/ml by shelf price (500 g lentejas @ $3.500 = $3.500)', () => {
  const parsed = parseRecipeOrPromptToShoppingItems('500 g de lentejas');
  expect(parsed).toEqual([
    expect.objectContaining({ name: 'lentejas', quantity: 500, unit: 'g', aisle: 'despensa' }),
  ]);

  const listItems = mergeGroupsIntoShoppingList([], [{ id: 'g', name: 'Lista', items: parsed }], []);
  listItems[0].confirmedPriceCop = 3500;
  listItems[0].estimatedPriceCop = 3500;
  listItems[0].priceSource = 'store';
  listItems[0].inCart = true;

  expect(computeShoppingItemTotalCop(listItems[0])).toBe(3500);
  expect(computeShoppingSummary(listItems, 85000)).toMatchObject({
    estimatedTotalCop: 3500,
    inCartTotalCop: 3500,
    remainingBudgetCop: 81500,
    overBudgetByCop: 0,
  });

  // Finalizing stores $3.500 in history (never $1.750.000), normalizes to 1 paq of 500 g, and records packageSize=500g in PriceBook
  const finalized = finalizeShoppingTrip({ id: activeId, items: listItems }, []);
  expect(finalized.list.history?.[0]?.totalCop).toBe(3500);
  expect(finalized.list.history?.[0]?.items[0]).toMatchObject({
    name: 'lentejas',
    quantity: 1,
    unit: 'paq',
    packageSize: 500,
  });
  expect(finalized.book[0]).toMatchObject({
    name: 'lentejas',
    unit: 'g',
    packageSize: 500,
    confirmedStorePriceCop: 3500,
  });
  expect(getEffectivePrice(finalized.book[0]).pricePer100Unit).toBe(700);

  // Scaled weight above known packageSize rounds up packs cleanly (1000g of 500g pack = 2 packs = $7.000)
  const scaled = { ...listItems[0], quantity: 1000, packageSize: 500 };
  expect(computeShoppingItemTotalCop(scaled)).toBe(7000);
});

it('splits natural Spanish lists with conjunctions and infers aisles automatically', () => {
  const items = parseRecipeOrPromptToShoppingItems('2 leches, pan y huevos');
  expect(items.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit, aisle: i.aisle }))).toEqual([
    { name: 'leches', quantity: 2, unit: 'und', aisle: 'lacteos' },
    { name: 'pan', quantity: 1, unit: 'und', aisle: 'panaderia' },
    { name: 'huevos', quantity: 1, unit: 'und', aisle: 'proteinas' },
  ]);

  // Preserves genuine compound pantry items while splitting surrounding entries
  const compound = parseRecipeOrPromptToShoppingItems('sal y pimienta, papel higiénico');
  expect(compound.map((i) => ({ name: i.name, aisle: i.aisle }))).toEqual([
    { name: 'sal y pimienta', aisle: 'despensa' },
    { name: 'papel higiénico', aisle: 'aseo' },
  ]);

  expect(inferShoppingAisle('1 libra de arroz')).toBe('despensa');
  expect(parseRecipeOrPromptToShoppingItems('1 libra de arroz')[0]).toMatchObject({
    name: 'arroz',
    quantity: 500,
    unit: 'g',
    aisle: 'despensa',
  });
});
