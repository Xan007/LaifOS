import {providers,cfg} from './agentProviders.ts';
import 'fake-indexeddb/auto';
import { it, expect, vi } from 'vitest';
import { LaifOSActionRegistry, TurnUndo, IndexedDbVaultAdapter, VaultManager, safeSettings, DEFAULT_USER_SETTINGS, journalContent, journalEntrySchema, paintVectors, drawing, type LaifosAgentContext } from '../src/index.ts';

it('only projects safe preferences', () => {
  expect(
    JSON.stringify(
      safeSettings({
        ...DEFAULT_USER_SETTINGS,
        apiKeys: { klipy: cfg.apiKey, unsplash: cfg.apiKey },
        aiProviders: providers,
      }),
    ),
  ).not.toMatch(/test-only|apiKey/);
});
it('preserves formatted paragraphs', () => {
  const doc = journalContent('**Nota**');
  expect(journalContent('Texto', doc).doc.content).toMatchObject([
    { type: 'paragraph', content: [{ marks: [{ type: 'bold' }] }] },
    { type: 'paragraph' },
  ]);
});
it.each([100, 256])('renders deterministic commands at %d', (size) => {
  const arc = vi.fn(),
    ctx = {
      canvas: { width: 256, height: 256 },
      arc,
      save: vi.fn(),
      restore: vi.fn(),
      scale: vi.fn(),
      beginPath: vi.fn(),
      fill: vi.fn(),
    };
  const input = drawing(size).parse({
    shapes: [{ kind: 'circle', x: 20, y: 30, radius: 10, fillColor: '#333' }],
  });
  paintVectors(ctx as unknown as CanvasRenderingContext2D, input, size);
  expect(arc).toHaveBeenCalledWith(20, 30, 10, 0, Math.PI * 2);
  expect(ctx.scale).toHaveBeenCalledWith(256 / size, 256 / size);
});
it('prefers daySummary in search_journal to save chat context', async () => {
  const storage = new IndexedDbVaultAdapter(crypto.randomUUID());
  const manager = new VaultManager(storage, {
    kdfParams: { v: 1, alg: 'argon2id', memorySize: 1024, iterations: 1, parallelism: 1 },
  });
  try {
    await manager.createVault(crypto.randomUUID());
    const repo = manager.getRepo();
    const nowIso = new Date().toISOString();
    await repo.put('journal_entry', journalEntrySchema, {
      id: 'entry-summary',
      title: 'Día largo',
      content: journalContent('Texto muy largo '.repeat(40)),
      emotions: ['Cansado'],
      toReread: false,
      daySummary: 'Reunión extensa y caminata corta para despejar.',
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    const search = LaifOSActionRegistry.find((t) => t.name === 'search_journal')!;
    const getEntry = LaifOSActionRegistry.find((t) => t.name === 'get_journal_entry')!;
    const context: LaifosAgentContext = {
      repo,
      remember: () => {},
      signal: repo.signal,
      media: new Map(),
      changed: async () => {},
      ui: async () => null,
    };
    const searchResult = await search.execute({ query: 'caminata' }, context);
    const rows = searchResult.data as Array<Record<string, unknown>>;
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id: 'entry-summary',
      daySummary: 'Reunión extensa y caminata corta para despejar.',
      hasFullText: true,
    });
    expect(rows[0]).not.toHaveProperty('excerpt');
    const fullResult = await getEntry.execute({ id: 'entry-summary' }, context);
    const full = fullResult.data as Record<string, unknown>;
    expect(full.daySummary).toBe('Reunión extensa y caminata corta para despejar.');
  } finally {
    manager.lockVault();
    await storage.clearAll();
    await storage.close();
  }
});

it('adds, updates, deletes habit roots and logs minimal leaves with undo support', async () => {
  const storage = new IndexedDbVaultAdapter(crypto.randomUUID());
  const manager = new VaultManager(storage, {
    kdfParams: { v: 1, alg: 'argon2id', memorySize: 1024, iterations: 1, parallelism: 1 },
  });
  try {
    await manager.createVault(crypto.randomUUID());
    const repo = manager.getRepo();
    const stack = new TurnUndo();
    const context: LaifosAgentContext = {
      repo,
      remember: stack.remember,
      signal: repo.signal,
      media: new Map(),
      changed: async () => {},
      ui: async () => null,
    };
    const createHabit = LaifOSActionRegistry.find((t) => t.name === 'create_habit')!;
    const addRoot = LaifOSActionRegistry.find((t) => t.name === 'add_habit_root')!;
    const updateRoot = LaifOSActionRegistry.find((t) => t.name === 'update_habit_root')!;
    const deleteRoot = LaifOSActionRegistry.find((t) => t.name === 'delete_habit_root')!;
    const logHabit = LaifOSActionRegistry.find((t) => t.name === 'log_habit')!;

    const { habitSchema } = await import('../src/schemas/index.ts');
    const created = (await createHabit.execute({ name: 'Leer', type: 'dual' }, context)).data as { id: string };
    await addRoot.execute(
      { habitId: created.id, kind: 'friction', text: 'Me da sueño en la noche' },
      context,
    );
    const withFriction = (await repo.get('habit', habitSchema, created.id))!;
    expect(withFriction.roots).toHaveLength(1);
    const rootId = withFriction.roots![0]!.id;

    await updateRoot.execute(
      { habitId: created.id, rootId, status: 'crossed' },
      context,
    );
    const updated = (await repo.get('habit', habitSchema, created.id))!;
    expect(updated.roots![0]!.status).toBe('crossed');

    await addRoot.execute(
      { habitId: created.id, kind: 'experiment', text: 'Leer 5 minutos al despertar', parentId: rootId },
      context,
    );
    const withExp = (await repo.get('habit', habitSchema, created.id))!;
    expect(withExp.roots).toHaveLength(2);
    expect(withExp.roots![1]!.parentId).toBe(rootId);

    await logHabit.execute(
      { id: created.id, date: '2026-12-21', mark: 'positive', leafType: 'minimal', frictionNote: 'Poco tiempo' },
      context,
    );
    const { habitLogSchema } = await import('../src/schemas/index.ts');
    const logged = (await repo.get('habit_log', habitLogSchema, `hlog-${created.id}-2026-12-21`))!;
    expect(logged.positiveCount).toBe(1);
    expect(logged.leafType).toBe('minimal');
    expect(logged.frictionNote).toBe('Poco tiempo');

    await deleteRoot.execute(
      { habitId: created.id, rootId: withExp.roots![1]!.id },
      context,
    );
    const deleted = (await repo.get('habit', habitSchema, created.id))!;
    expect(deleted.roots).toHaveLength(1);

    await stack.undo();
    const undone = await repo.list('habit', habitSchema);
    expect(undone).toEqual([]);
  } finally {
    manager.lockVault();
    await storage.clearAll();
    await storage.close();
  }
});
