import 'fake-indexeddb/auto';
import { it, expect, vi } from 'vitest';
import { LaifOSActionRegistry, runWithFallback, runAgentTurn, TurnUndo, IndexedDbVaultAdapter, VaultManager, planSchema, todoItemSchema, type AiChatRequest, type AiProviderId, type LaifosAgentContext } from '../src/index.ts';

import {providers} from './agentProviders.ts';
const spec = LaifOSActionRegistry.find((t) => t.name === 'list_plans')!;
const base: AiChatRequest = { messages: [{ role: 'user', content: 'planes' }], tools: [spec] };
const chain = (...providers: AiProviderId[]) =>
  providers.map((provider) => ({ provider, enabled: true, model: 'test', id: provider }));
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
