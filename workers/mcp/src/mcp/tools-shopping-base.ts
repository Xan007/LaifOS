import type { McpToolDef } from "./tools.ts";
import { cookAnimationTool } from "./cook-scene.ts";
import { BASE_TOOLS } from "./tools-base.ts";
import { SHOPPING_COOK_TOOLS } from "./tools-shopping-cook.ts";
import { SHOPPING_GROUPS_TOOLS } from "./tools-shopping-groups.ts";
import { SHOPPING_LIST_TOOLS } from "./tools-shopping-list.ts";
import { SHOPPING_PRICES_TOOLS } from "./tools-shopping-prices.ts";

export const SHOPPING_AND_BASE_TOOLS: readonly McpToolDef[] = [
  ...SHOPPING_LIST_TOOLS,
  ...SHOPPING_GROUPS_TOOLS,
  ...SHOPPING_PRICES_TOOLS,
  cookAnimationTool,
  ...SHOPPING_COOK_TOOLS,
  ...BASE_TOOLS,
];
