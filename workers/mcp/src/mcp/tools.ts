import { MORNING_TOOLS } from "./tools-morning.ts";
import type { McpVaultRepo } from "../vault/mcp-repo.ts";
import { CORE_OVERVIEW_AND_TODO_TOOLS } from "./tools-core.ts";
import { HABIT_AND_JOURNAL_TOOLS } from "./tools-habits-journal.ts";
import { PLAN_AND_THOUGHT_TOOLS } from "./tools-plans-thoughts.ts";
import { SHOPPING_AND_BASE_TOOLS } from "./tools-shopping-base.ts";
import { TRAINING_TOOLS } from "./tools-training.ts";
import { UNIVERSITY_TOOLS } from "./tools-university.ts";

export interface McpToolDef {
  readonly name: string;
  readonly title?: string;
  readonly description: string;
  readonly action: "read" | "write";
  readonly destructive?: boolean;
  readonly idempotent?: boolean;
  readonly entityType: string;
  readonly inputSchema: Record<string, unknown>;
  readonly execute: (repo: McpVaultRepo, args: unknown) => Promise<unknown>;
}

/** Complete LaifOS MCP toolset across all non-secret collections. */
export const CORE_MCP_TOOLS: readonly McpToolDef[] = [
  ...CORE_OVERVIEW_AND_TODO_TOOLS,
  ...HABIT_AND_JOURNAL_TOOLS,
  ...PLAN_AND_THOUGHT_TOOLS,
  ...SHOPPING_AND_BASE_TOOLS,
  ...TRAINING_TOOLS,
  ...UNIVERSITY_TOOLS,
  ...MORNING_TOOLS,
];

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export const MCP_CATALOG = CORE_MCP_TOOLS.map(({ name, title, description, inputSchema, action, destructive, idempotent }) => {
  const isRead = action === "read";
  return {
    name,
    ...(title ? { title } : {}),
    description,
    inputSchema,
    annotations: {
      readOnlyHint: isRead,
      destructiveHint: isRead ? false : (destructive ?? true),
      idempotentHint: isRead ? true : (idempotent ?? false),
      openWorldHint: false,
    },
  };
});

const queries = [
  ["laifos_cook_live", "get", "Consulta la cocina en curso."],
  ["laifos_shopping_groups", "list", "Lista grupos y recetas."],
  ["laifos_price_book", "search", "Busca precios guardados.", "query", "store", "limit"],
] as const;

// Keep the same names for clients that refresh a grant with narrower scopes.
const queryTools = queries.map(([name, action, description, ...keys]): McpToolDef => {
  const source = CORE_MCP_TOOLS.find(tool => tool.name === name)!;
  const props = source.inputSchema.properties as Record<string, unknown>;
  return {
    ...source, action: "read", description,
    inputSchema: { type: "object", properties: {
      action: { type: "string", enum: [action] },
      ...Object.fromEntries(keys.map(key => [key, props[key]])),
    } },
    execute(repo, args) {
      const input = args as Record<string, unknown>;
      if (input.action !== undefined && input.action !== action) throw new Error("MISSING_SCOPE");
      return source.execute(repo, { ...input, action });
    },
  };
});

export function resolveTool(name: string, scopes: ReadonlySet<string>) {
  const query = scopes.has("laifos:read") && !scopes.has("laifos:write")
    ? queryTools.find(tool => tool.name === name) : undefined;
  return query ?? CORE_MCP_TOOLS.find(tool => tool.name === name);
}

export function toolCatalog(scopes: ReadonlySet<string>) {
  const tools = MCP_CATALOG.filter(tool => scopes.has(tool.annotations.readOnlyHint ? "laifos:read" : "laifos:write"));
  if (scopes.has("laifos:read") && !scopes.has("laifos:write")) {
    for (const tool of queryTools) {
      tools.push({
        name: tool.name, description: tool.description, inputSchema: tool.inputSchema,
        annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
      });
    }
  }
  return tools;
}

/** Deterministic fingerprint of all exported tool names, descriptions, and JSON schemas. */
export const MCP_SCHEMA_HASH: string = fnv1aHex(JSON.stringify(MCP_CATALOG));

export const MCP_SERVER_VERSION = `1.2.0-${MCP_SCHEMA_HASH}`;
