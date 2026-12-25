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

/** Complete LaifOS MCP toolset (28 tools across all non-secret collections). */
export const CORE_MCP_TOOLS: readonly McpToolDef[] = [
  ...CORE_OVERVIEW_AND_TODO_TOOLS,
  ...HABIT_AND_JOURNAL_TOOLS,
  ...PLAN_AND_THOUGHT_TOOLS,
  ...SHOPPING_AND_BASE_TOOLS,
  ...TRAINING_TOOLS,
];
