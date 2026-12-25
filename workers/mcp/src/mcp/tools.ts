import type { McpVaultRepo } from "../vault/mcp-repo.ts";
import { CORE_OVERVIEW_AND_TODO_TOOLS } from "./tools-core.ts";
import { HABIT_AND_JOURNAL_TOOLS } from "./tools-habits-journal.ts";
import { PLAN_AND_THOUGHT_TOOLS } from "./tools-plans-thoughts.ts";
import { SHOPPING_AND_BASE_TOOLS } from "./tools-shopping-base.ts";
import { TRAINING_TOOLS } from "./tools-training.ts";

export interface McpToolDef {
  readonly name: string;
  readonly description: string;
  readonly action: "read" | "write";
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
];

function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/** Deterministic fingerprint of all exported tool names, descriptions, and JSON schemas. */
export const MCP_SCHEMA_HASH: string = fnv1aHex(
  JSON.stringify(
    CORE_MCP_TOOLS.map((t) => ({
      name: t.name,
      description: t.description,
      inputSchema: t.inputSchema,
    })),
  ),
);

export const MCP_SERVER_VERSION = `1.2.0-${MCP_SCHEMA_HASH}`;
