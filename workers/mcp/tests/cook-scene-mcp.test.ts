import { describe, expect, it } from 'vitest';
import { cookAnimationTool } from '../src/mcp/cook-scene.ts';
import { SHOPPING_GROUPS_TOOLS } from '../src/mcp/tools-shopping-groups.ts';
import { SHOPPING_COOK_TOOLS } from '../src/mcp/tools-shopping-cook.ts';
import type { McpVaultRepo } from '../src/vault/mcp-repo.ts';

function createMemoryRepo(): McpVaultRepo {
  const store = new Map<string, { data: unknown; version: number; updatedAt: string; deletedAt: string | null }>();
  const key = (type: string, id: string) => `${type}:${id}`;
  return {
    get: async (type, _schema, id) => (store.get(key(type, id)) as never) ?? null,
    list: async (type) =>
      [...store.entries()]
        .filter(([k]) => k.startsWith(`${type}:`))
        .map(([, v]) => v as never),
    put: async (type, _schema, value, opts) => {
      const id = (value as { id: string }).id;
      const version = (opts?.baseVersion ?? 0) + 1;
      const updatedAt = opts?.updatedAt ?? new Date().toISOString();
      const deletedAt = opts?.deletedAt ?? null;
      const record = { data: value, version, updatedAt, deletedAt };
      store.set(key(type, id), record);
      return record as never;
    },
  } as McpVaultRepo;
}

describe('cook scene MCP tool extensions', () => {
  it('exposes new vocabulary, surfaceAnchors, and warning-free examples', async () => {
    const repo = createMemoryRepo();
    const guide = (await cookAnimationTool.execute(repo, {})) as {
      actions: string[];
      foods: string[];
      vessels: string[];
      objects: string[];
      motions: string[];
      anchors: string[];
      surfaceAnchors: Record<string, { x: number; y: number }>;
      examples: unknown[];
    };

    expect(guide.actions).toEqual(expect.arrayContaining(['preheat', 'press', 'sift', 'crush']));
    expect(guide.foods).toEqual(expect.arrayContaining(['powder', 'butter', 'spices', 'pastry']));
    expect(guide.vessels).toEqual(expect.arrayContaining(['tray', 'airfryer', 'oven', 'jar']));
    expect(guide.objects).toEqual(expect.arrayContaining(['fork', 'spatula', 'whisk']));
    expect(guide.motions).toEqual(expect.arrayContaining(['press', 'sprinkle', 'shake', 'rise', 'wobble', 'flip', 'stir']));
    expect(guide.anchors).toEqual(expect.arrayContaining(['board', 'bowl', 'pan', 'pot', 'tray', 'airfryer', 'oven', 'center']));
    expect(guide.surfaceAnchors.tray).toEqual({ x: 50, y: 73 });

    for (const scene of guide.examples) {
      const res = (await cookAnimationTool.execute(repo, { scene })) as { valid: boolean; warnings?: string[] };
      expect(res.valid).toBe(true);
      expect(res.warnings).toBeUndefined();
    }
  });

  it('returns clear warnings for incoherent combinations and rejects invalid inputs', async () => {
    const repo = createMemoryRepo();

    const preheatWithFood = (await cookAnimationTool.execute(repo, {
      scene: { action: 'preheat', vessel: 'oven', food: 'bread' },
    })) as { valid: boolean; warnings?: string[] };
    expect(preheatWithFood.valid).toBe(true);
    expect(preheatWithFood.warnings?.some((w) => w.includes('preheat'))).toBe(true);

    const missingFood = (await cookAnimationTool.execute(repo, {
      scene: { action: 'bake', vessel: 'oven' },
    })) as { valid: boolean; warnings?: string[] };
    expect(missingFood.warnings?.some((w) => w.includes('falta food'))).toBe(true);

    const sameFinish = (await cookAnimationTool.execute(repo, {
      scene: { action: 'bake', food: 'pastry', finish: 'golden', toFinish: 'golden' },
    })) as { valid: boolean; warnings?: string[] };
    expect(sameFinish.warnings?.some((w) => w.includes('toFinish'))).toBe(true);

    const wrongVessel = (await cookAnimationTool.execute(repo, {
      scene: { action: 'bake', food: 'pastry', vessel: 'pan' },
    })) as { valid: boolean; warnings?: string[] };
    expect(wrongVessel.warnings?.some((w) => w.includes('vessel'))).toBe(true);

    await expect(
      cookAnimationTool.execute(repo, { scene: { action: 'sift', food: 'powder', tint: 'not-hex' } }),
    ).rejects.toThrow();
  });

  it('persists extended scenes through shopping_groups and cook_live', async () => {
    const repo = createMemoryRepo();
    const groupsTool = SHOPPING_GROUPS_TOOLS[0]!;
    const cookLiveTool = SHOPPING_COOK_TOOLS[0]!;

    const upserted = (await groupsTool.execute(repo, {
      action: 'upsert',
      name: 'Panderitos',
      kind: 'recipe',
      items: [{ name: 'Almidón de yuca', quantity: 250, unit: 'g' }],
      steps: [
        {
          id: 'step-preheat',
          text: 'Precalienta el horno.',
          scene: { action: 'preheat', vessel: 'oven' },
        },
        {
          id: 'step-press',
          text: 'Marca con tenedor.',
          scene: {
            action: 'press',
            food: 'pastry',
            vessel: 'tray',
            layers: [{ object: 'fork', motion: 'press', anchor: 'tray' }],
          },
        },
      ],
    })) as { group: { id: string; steps: Array<{ id: string; scene?: unknown }> } };

    expect(upserted.group.steps[0]?.scene).toEqual({ action: 'preheat', vessel: 'oven' });
    expect(upserted.group.steps[1]?.scene).toMatchObject({ action: 'press', vessel: 'tray' });

    await cookLiveTool.execute(repo, { action: 'start', groupId: upserted.group.id });
    const patched = (await cookLiveTool.execute(repo, {
      action: 'update',
      patchSteps: [
        {
          id: 'step-press',
          scene: {
            action: 'bake',
            food: 'pastry',
            vessel: 'tray',
            finish: 'plain',
            toFinish: 'golden',
            tint: '#f3d19a',
          },
        },
      ],
    })) as { steps: Array<{ id: string; scene?: unknown }> };

    expect(patched.steps.find((s) => s.id === 'step-press')?.scene).toMatchObject({
      action: 'bake',
      toFinish: 'golden',
      tint: '#f3d19a',
    });
  });
});
