import { EntityProfile } from '@laifos/entities';
import 'fake-indexeddb/auto';
import { it, expect, vi } from 'vitest';
import {
  LaifOSActionRegistry,
  IndexedDbVaultAdapter,
  VaultManager,
  runAgentTurn,
  runWithFallback,
  TurnUndo,
  type AiChatRequest,
  type AiToolCall,
  type LaifosAgentContext,
} from '../src/index.ts';
import { selectToolsForTurn } from '../src/ai/tools/selection.ts';

const request: AiChatRequest = {
  messages: [{ role: 'user', content: 'Crea un plan y un pendiente para hoy' }],
};
const response = { provider: 'groq' as const, model: 'test', content: 'OK', attempts: [], fallbackUsed: false };
function fixture() {
  const storage = new IndexedDbVaultAdapter(crypto.randomUUID());
  const manager = new VaultManager(storage);
  const stack = new TurnUndo();
  return { storage, manager, stack };
}
it('offers focused tools and can load an unrelated domain on demand', () => {
  const selected = selectToolsForTurn(LaifOSActionRegistry, request.messages).map((t) => t.name);
  expect(selected).toEqual(expect.arrayContaining(['load_tools', 'create_plan', 'create_todo']));
  expect(selected.length).toBeLessThan(12);
  const loaded = selectToolsForTurn(LaifOSActionRegistry, [
    ...request.messages,
    { role: 'tool', name: 'load_tools', toolCallId: 'a', result: { domain: 'habit' }, isError: false },
  ]);
  expect(loaded.some((t) => t.name === 'log_habit')).toBe(true);
});
it('does not replay private dialogue lines and asks before destructive operations', async () => {
  const { storage, manager, stack } = fixture();
  try {
    await manager.createVault(crypto.randomUUID());
    const repo = manager.getRepo();
    const context: LaifosAgentContext = {
      repo,
      remember: stack.remember,
      signal: repo.signal,
      ui: async () => {},
      changed: async () => {},
      media: new Map(),
    };
    const ask = vi.fn(async () => false);
    const options = { context, share: ask, confirm: ask, trace: vi.fn() };
    const invoke = (call: AiToolCall) =>
      runAgentTurn(request, { ...options, run: async () => ({ ...response, toolCalls: [call] }) });
    for (const operation of ['remove', 'clear', 'set', 'delete_state']) {
      const animation = operation === 'delete_state';
      await expect(
        invoke({
          id: 'a',
          name: animation ? 'manage_entity_animation' : 'manage_entity_dialogues',
          input: { id: 'sample', operation, ...(animation ? { state: 'walk' } : { trigger: 'touch' }) },
        }),
      ).rejects.toMatchObject({ name: 'AbortError' });
    }
    expect(ask).toHaveBeenCalledTimes(4);
    const now = new Date().toISOString();
    const profile = EntityProfile.parse({
      id: 'sample',
      name: 'Sample',
      active: true,
      scale: 'md',
      autonomyLevel: 'quiet',
      respectDespejar: true,
      createdAt: now,
      updatedAt: now,
      clips: {
        idle: {
          state: 'idle',
          fps: 4,
          loop: true,
          frameCount: 1,
          frameWidth: 256,
          frameHeight: 256,
          spriteBlobId: 'sample',
        },
      },
      dialogues: [{ trigger: 'touch', lines: ['private line'] }],
    });
    await repo.put('entity', EntityProfile, profile);
    const dialogue = LaifOSActionRegistry.find((t) => t.name === 'manage_entity_dialogues')!;
    const changed = await dialogue.execute(
      { id: profile.id, trigger: 'touch', operation: 'append', lines: ['new line'] },
      context,
    );
    expect(JSON.stringify(changed)).not.toContain('private line');
    expect((await repo.get('entity', EntityProfile, profile.id))?.dialogues[0].lines).toEqual([
      'private line',
      'new line',
    ]);
    await stack.undo();
    expect(await repo.get('entity', EntityProfile, profile.id)).toEqual(profile);

    const long = 'x'.repeat(3600);
    const share = vi.fn(async () => true);
    let result: unknown;
    await runAgentTurn(request, {
      ...options,
      share,
      tools: [
        {
          ...LaifOSActionRegistry.find((t) => t.name === 'list_plans')!,
          execute: async () => ({ data: { long } }),
        },
      ],
      run: async (r) => {
        const last = r.messages.at(-1);
        if (last?.role === 'tool') {
          result = last.result;
          return response;
        }
        return { ...response, toolCalls: [{ id: 'read', name: 'list_plans', input: {} }] };
      },
    });
    expect(result).toEqual({ long });
    expect(share).toHaveBeenCalledWith(JSON.stringify(result, null, 2));
  } finally {
    manager.lockVault();
    await storage.clearAll();
    await storage.close();
  }
});
it('falls back on depleted billing without repeating provider diagnostics', async () => {
  const providers = { gemini: { enabled: true, apiKey: 'fake' }, groq: { enabled: true, apiKey: 'fake' } };
  const chain = (['gemini', 'groq'] as const).map((provider) => ({
    id: provider,
    model: 'test',
    enabled: true,
    provider,
  }));
  const fetchFn = vi
    .fn()
    .mockResolvedValueOnce(Response.json({ error: { message: 'private detail' } }, { status: 402 }))
    .mockResolvedValueOnce(Response.json({ choices: [{ message: { content: 'OK' } }] }));
  const reply = await runWithFallback(request, { providers, chain, fetchFn });
  expect(reply.provider).toBe('groq');
  expect(JSON.stringify(reply)).not.toContain('private detail');
});

it.each([
  ['auto_safe', 1],
  ['confirm_writes', 2],
  ['full_auto', 0],
] as const)('separates sharing from action approval under %s', async (policy, count) => {
  const { storage, manager, stack } = fixture();
  try {
    await manager.createVault(crypto.randomUUID());
    const repo = manager.getRepo();
    const context: LaifosAgentContext = {
      repo,
      remember: stack.remember,
      signal: repo.signal,
      ui: async () => {},
      changed: async () => {},
      media: new Map(),
    };
    const confirm = vi.fn(async () => true);
    const share = vi.fn(async () => true);
    const tools = (['write', 'destructive', 'read'] as const).map((risk) => ({
      ...LaifOSActionRegistry.find((t) => t.name === 'list_todos')!,
      name: 'test_' + risk,
      risk,
      execute: vi.fn(async () => ({ data: { ok: true } })),
    }));
    const calls = tools.map((t) => ({ name: t.name, id: t.name, input: {} }));
    let first = true;
    await runAgentTurn(request, {
      context,
      policy,
      tools,
      confirm,
      share,
      trace: vi.fn(),
      run: async () => {
        if (!first) return response;
        first = false;
        return { ...response, toolCalls: calls };
      },
    });
    expect(confirm).toHaveBeenCalledTimes(count);
    expect(share).toHaveBeenCalledTimes(1);
    for (const t of tools) expect(t.execute).toHaveBeenCalledOnce();
  } finally {
    manager.lockVault();
    await storage.clearAll();
    await storage.close();
  }
});

it('caches identical read calls within a turn and invalidates cache after a write', async () => {
  const { storage, manager, stack } = fixture();
  try {
    await manager.createVault(crypto.randomUUID());
    const repo = manager.getRepo();
    const context: LaifosAgentContext = {
      repo,
      remember: stack.remember,
      signal: repo.signal,
      ui: async () => {},
      changed: async () => {},
      media: new Map(),
    };
    const readTool = {
      ...LaifOSActionRegistry.find((t) => t.name === 'list_todos')!,
      name: 'test_read',
      risk: 'read' as const,
      execute: vi.fn(async () => ({ data: { items: ['a'] } })),
    };
    const writeTool = {
      ...LaifOSActionRegistry.find((t) => t.name === 'list_todos')!,
      name: 'test_write',
      risk: 'write' as const,
      execute: vi.fn(async () => ({ data: { ok: true } })),
    };
    const share = vi.fn(async () => true);
    let step = 0;
    const seenToolResults: unknown[] = [];
    await runAgentTurn(request, {
      context,
      policy: 'full_auto',
      tools: [readTool, writeTool],
      confirm: async () => true,
      share,
      trace: vi.fn(),
      run: async (r) => {
        const last = r.messages.at(-1);
        if (last?.role === 'tool') seenToolResults.push(last.result);
        step += 1;
        if (step === 1) return { ...response, toolCalls: [{ id: '1', name: 'test_read', input: {} }] };
        if (step === 2) return { ...response, toolCalls: [{ id: '2', name: 'test_read', input: {} }] };
        if (step === 3) return { ...response, toolCalls: [{ id: '3', name: 'test_write', input: {} }] };
        if (step === 4) return { ...response, toolCalls: [{ id: '4', name: 'test_read', input: {} }] };
        return response;
      },
    });
    expect(readTool.execute).toHaveBeenCalledTimes(2);
    expect(share).toHaveBeenCalledTimes(2);
    expect(seenToolResults[1]).toMatchObject({ cached: true, data: { items: ['a'] } });
  } finally {
    manager.lockVault();
    await storage.clearAll();
    await storage.close();
  }
});
