import 'fake-indexeddb/auto';
import { it, expect, vi } from 'vitest';
import {
  LaifOSActionRegistry,
  runWithFallback,
  runAgentTurn,
  TurnUndo,
  IndexedDbVaultAdapter,
  VaultManager,
  planSchema,
  todoItemSchema,
  safeSettings,
  DEFAULT_USER_SETTINGS,
  journalContent,
  journalEntrySchema,
  paintVectors,
  drawing,
  type AiChatRequest,
  type AiProviderId,
  type LaifosAgentContext,
} from '../src/index.ts';

const spec = LaifOSActionRegistry.find((t) => t.name === 'list_plans')!;
const base: AiChatRequest = { messages: [{ role: 'user', content: 'planes' }], tools: [spec] };
const chain = (...providers: AiProviderId[]) =>
  providers.map((provider) => ({ provider, enabled: true, model: 'test', id: provider }));
const cfg = { enabled: true, apiKey: 'test-only' };
const providers = { anthropic: cfg, gemini: cfg, openai: cfg, 'openai-compatible': cfg };
it.each(['openai-compatible', 'anthropic', 'gemini'] as const)('round trips calls on %s', async (provider) => {
  const { name } = spec;
  const google = provider === 'gemini',
    claude = provider === 'anthropic';
  const payload = google
    ? {
        candidates: [
          { content: { parts: [{ functionCall: { name, args: {} }, thoughtSignature: 'signature' }] } },
        ],
      }
    : claude
      ? { content: [{ type: 'tool_use', id: 'a', name, input: {} }] }
      : { choices: [{ message: { tool_calls: [{ id: 'a', function: { name, arguments: '{}' } }] } }] };
  const bodies: string[] = [];
  const options = {
    providers,
    chain: chain(provider),
    fetchFn: async (_: unknown, init?: RequestInit) => {
      bodies.push(String(init?.body));
      return Response.json(payload);
    },
  };
  const { toolCalls } = await runWithFallback(base, options);
  expect(toolCalls?.[0]).toMatchObject({ name, input: {} });
  expect(bodies[0]).toContain(google ? 'functionDeclarations' : claude ? 'input_schema' : 'parameters');
  expect(bodies[0]).not.toContain('additionalProperties');
  await runWithFallback(
    {
      ...base,
      messages: [
        ...base.messages,
        { role: 'assistant', content: '', toolCalls },
        { role: 'tool', toolCallId: toolCalls![0].id, name, isError: false, result: [] },
      ],
    },
    options,
  );
  expect(bodies[1]).toContain(google ? 'functionResponse' : claude ? 'tool_result' : 'tool_call_id');
});
it('replays a tool result on a second provider', async () => {
  const request: AiChatRequest = {
    ...base,
    messages: [
      ...base.messages,
      { role: 'assistant', content: '', toolCalls: [{ name: spec.name, id: 'x', input: {} }] },
      { role: 'tool', toolCallId: 'x', name: spec.name, result: [], isError: false },
    ],
  };
  const fetchFn = vi
    .fn()
    .mockResolvedValueOnce(new Response('unsupported tools', { status: 400 }))
    .mockResolvedValueOnce(Response.json({ content: [{ type: 'text', text: 'OK' }] }));
  const result = await runWithFallback(request, { providers, chain: chain('openai', 'anthropic'), fetchFn });
  expect(result.fallbackUsed).toBe(true);
  expect(fetchFn.mock.calls[1][1].body).toContain('tool_result');
});
it('supports local JSON calls', async () => {
  const result = await runWithFallback(
    { ...base, jsonProtocol: true },
    {
      providers,
      chain: chain('ollama'),
      fetchFn: async () =>
        Response.json({
          choices: [{ message: { content: JSON.stringify({ calls: [{ name: spec.name, input: {} }] }) } }],
        }),
    },
  );
  expect(result.toolCalls?.[0].name).toBe(spec.name);
});
it('commits encrypted chained writes, refuses unapproved deletion and restores the turn', async () => {
  const storage = new IndexedDbVaultAdapter(crypto.randomUUID());
  const manager = new VaultManager(storage, {
    kdfParams: { v: 1, alg: 'argon2id', memorySize: 1024, iterations: 1, parallelism: 1 },
  });
  try {
    await manager.createVault(crypto.randomUUID());
    const repo = manager.getRepo(),
      stack = new TurnUndo();
    const context: LaifosAgentContext = {
      repo,
      remember: stack.remember,
      signal: repo.signal,
      media: new Map(),
      changed: async () => {},
      ui: async () => 'data:image/png;base64,AA==',
    };
    const confirm = vi.fn(async () => false);
    const opts = { context, trace: vi.fn(), share: async () => true, confirm };
    const response = {
      model: 'test',
      provider: 'ollama' as const,
      content: 'ok',
      attempts: [],
      fallbackUsed: false,
    };
    let i = 0,
      planId = '';
    await runAgentTurn(base, {
      ...opts,
      run: async (r) => {
        const last = r.messages.at(-1);
        const data = (last?.role === 'tool' ? last.result : {}) as { id: string; targetId: string };
        if (i === 1) planId = data.id;
        const calls = [
          { name: 'create_plan', input: { title: 'Test drawing' } },
          { name: 'manage_plan_steps', input: { id: planId, kind: 'step', operation: 'add', text: 'Sketch' } },
          {
            name: 'draw_plan_step_canvas',
            input: { id: planId, stepId: data.targetId, background: '#abcdef' },
          },
          { name: 'create_todo', input: { text: 'Test todo', bucket: 'today' } },
        ];
        const call = calls[i++];
        return call ? { ...response, toolCalls: [{ id: String(i), ...call }] } : response;
      },
    });
    expect((await repo.list('plan', planSchema))[0].stages[0].steps[0].fill?.drawing).toContain('image/png');
    expect(await repo.list('todo_item', todoItemSchema)).toHaveLength(1);
    expect(JSON.stringify(await repo.listRaw())).not.toMatch(/Test drawing|Sketch|Test todo/);
    expect(confirm).not.toHaveBeenCalled();
    await expect(
      runAgentTurn(base, {
        ...opts,
        run: async () => ({
          ...response,
          toolCalls: [{ name: 'delete_plan', input: { id: planId }, id: 'd' }],
        }),
      }),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(confirm).toHaveBeenCalledOnce();
    expect(await repo.list('plan', planSchema)).toHaveLength(1);
    const controller = new AbortController();
    const approve = vi.fn(async () => {
      controller.abort();
      return true;
    });
    await expect(
      runAgentTurn(
        { ...base, signal: controller.signal },
        {
          ...opts,
          policy: 'confirm_writes',
          confirm: approve,
          run: async () => ({
            ...response,
            toolCalls: [{ name: 'create_todo', input: { text: 'cancelled', bucket: 'week' }, id: 'x' }],
          }),
        },
      ),
    ).rejects.toMatchObject({ name: 'AbortError' });
    expect(approve).toHaveBeenCalledOnce();
    expect(await repo.list('todo_item', todoItemSchema)).toHaveLength(1);
    await stack.undo();
    expect(await repo.list('plan', planSchema)).toEqual([]);
    expect(await repo.list('todo_item', todoItemSchema)).toEqual([]);
  } finally {
    manager.lockVault();
    await storage.clearAll();
    await storage.close();
  }
});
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
