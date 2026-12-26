import type { McpVaultRepo } from "../src/vault/mcp-repo.ts";

function createFakeRepo(): McpVaultRepo {
  const store = new Map<string, { entityType: string; version: number; data: unknown; deletedAt: string | null }>();
  return {
    list: async (entityType) =>
      [...store.entries()]
        .filter(([, v]) => v.entityType === entityType && v.deletedAt === null)
        .map(([id, v]) => ({ id, version: v.version, data: v.data, updatedAt: "", deletedAt: null })),
    get: async (entityType, _schema, id) => {
      const entry = store.get(id);
      if (!entry || entry.entityType !== entityType || entry.deletedAt !== null) return null;
      return { id, version: entry.version, data: entry.data, updatedAt: "", deletedAt: null };
    },
    put: async (entityType, schema, value, opts) => {
      const parsed = schema.parse(value) as { id: string };
      store.set(parsed.id, {
        entityType,
        version: (opts?.baseVersion ?? 0) + 1,
        data: parsed,
        deletedAt: opts?.deletedAt ?? null,
      });
      return { id: parsed.id, version: (opts?.baseVersion ?? 0) + 1, updatedAt: opts?.updatedAt ?? "" };
    },
  } as McpVaultRepo;
}


export { createFakeRepo };
