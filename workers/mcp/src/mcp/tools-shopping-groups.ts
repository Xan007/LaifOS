import {
  activeId,
  calculateGroupTotalCop,
  computeRecipeCostSummary,
  createGroupFromItems,
  estimateRecipeNutritionPerServing,
  filterShoppingGroups,
  inferShoppingAisle,
  mergeGroupsIntoShoppingList,
  priceBookSchema,
  shoppingGroupSchema,
  shoppingListSchema,
  upsertPriceBookFromItem,
  type RecipeStep,
  type ShoppingGroup,
  type ShoppingListState,
} from "@laifos/core";
import type { z } from "zod";
import type { McpToolDef } from "./tools.ts";
import { persistBookChanges } from "./tools-shopping-helpers.ts";
import {
  SHOPPING_GROUPS_INPUT_SCHEMA,
  shoppingGroupsArgs,
  type recipeStepInput,
} from "./tools-shopping-groups-schema.ts";

function mapStepInput(s: z.infer<typeof recipeStepInput>): RecipeStep {
  return {
    id: s.id ?? crypto.randomUUID(),
    ...(s.title ? { title: s.title } : {}),
    text: s.text,
    ...(s.ingredients?.length ? { ingredients: s.ingredients } : {}),
    ...(s.ingredientRefs?.length ? { ingredientRefs: s.ingredientRefs } : {}),
    ...(s.troubleshooting?.length ? { troubleshooting: s.troubleshooting } : {}),
    ...(s.scene ? { scene: s.scene } : {}),
    ...(s.visualCue ? { visualCue: s.visualCue } : {}),
    ...(s.tip ? { tip: s.tip } : {}),
    ...(s.durationMinutes !== undefined ? { durationMinutes: s.durationMinutes } : {}),
    ...(s.durationSeconds !== undefined ? { durationSeconds: s.durationSeconds } : {}),
    ...(s.track ? { track: s.track } : {}),
    ...(s.kind ? { kind: s.kind } : {}),
    ...(s.parallelWith?.length ? { parallelWith: s.parallelWith } : {}),
    ...(s.dependsOn?.length ? { dependsOn: s.dependsOn } : {}),
    ...(s.timerLabel ? { timerLabel: s.timerLabel } : {}),
    ...(s.autoStartTimer !== undefined ? { autoStartTimer: s.autoStartTimer } : {}),
    ...(s.heat ? { heat: s.heat } : {}),
    ...(s.temperatureC !== undefined ? { temperatureC: s.temperatureC } : {}),
    ...(s.rounds !== undefined ? { rounds: s.rounds } : {}),
    ...(s.roundLabel ? { roundLabel: s.roundLabel } : {}),
    ...(s.smartExtendSeconds !== undefined ? { smartExtendSeconds: s.smartExtendSeconds } : {}),
    ...(s.reminders?.length ? { reminders: s.reminders } : {}),
  };
}

export const SHOPPING_GROUPS_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_shopping_groups",
    title: "Recetas y grupos de compras",
    description:
      "Gestiona recetas permanentes y combos guardados (list, upsert, apply_to_list, save_from_current_list, delete, set_scene, clear_scene). Consulta laifos_cook_animation para ejemplos y validación (incluye tint, preheat vacío, press/sift/crush, tray/airfryer/oven/jar, toFinish, motion+anchor y primitivas de drawing). Para controlar el cocinado en vivo usa laifos_cook_live.",
    action: "write",
    entityType: "shopping_group",
    inputSchema: SHOPPING_GROUPS_INPUT_SCHEMA,
    execute: async (repo, rawArgs) => {
      const args = shoppingGroupsArgs.parse(rawArgs ?? {});
      if (args.action === "set_scene" || args.action === "clear_scene") {
        const clear = args.action === "clear_scene";
        if (
          !args.groupId ||
          (args.allSteps ? !clear || args.stepId : !args.stepId) ||
          clear === Boolean(args.scene)
        ) {
          throw new Error(
            "Specify groupId and stepId. Supply scene only for set_scene. Use allSteps only to clear the entire recipe.",
          );
        }
        const record = await repo.get("shopping_group", shoppingGroupSchema, args.groupId);
        if (!record || record.data.deletedAt || record.data.kind !== "recipe") {
          throw new Error("Recipe not found");
        }
        const steps = record.data.steps ?? [];
        if (!args.allSteps && !steps.some((s) => s.id === args.stepId)) {
          throw new Error("Step not found");
        }
        const updatedAt = new Date().toISOString();
        const group = {
          ...record.data,
          updatedAt,
          steps: steps.map((step) => {
            if (!args.allSteps && step.id !== args.stepId) return step;
            const next = { ...step };
            if (clear) delete next.scene;
            else next.scene = args.scene;
            return next;
          }),
        };
        await repo.put("shopping_group", shoppingGroupSchema, group, {
          baseVersion: record.version,
          updatedAt,
        });
        return { group };
      }

      const [groupRecords, bookRecords] = await Promise.all([
        repo.list("shopping_group", shoppingGroupSchema),
        repo.list("price_book", priceBookSchema),
      ]);
      const bookEntries = bookRecords.map((r) => r.data);
      const now = new Date().toISOString();

      if (args.action === "list") {
        const lists = await repo.list("shopping_list", shoppingListSchema);
        const listItems = lists[0]?.data.items ?? [];
        const filtered = filterShoppingGroups(
          groupRecords.map((g) => g.data),
          {
            query: args.query,
            kind: args.kind,
            effort: args.effort,
            mealType: args.mealType,
            maxMinutes: args.maxMinutes,
            onePan: args.onePan,
          },
        );
        const enriched = filtered.map((g) => {
          const cost = computeRecipeCostSummary(g, bookEntries, listItems);
          return {
            ...g,
            kind: g.kind ?? (g.steps?.length ? "recipe" : "group"),
            estimatedTotalCop: calculateGroupTotalCop(g, bookEntries, listItems),
            ...(cost.costPerServingCop != null ? { estimatedCostPerServingCop: cost.costPerServingCop } : {}),
            estimatedNutritionPerServing: estimateRecipeNutritionPerServing(g, bookEntries),
          };
        });
        return { count: enriched.length, groups: enriched };
      }

      if (args.action === "delete") {
        const targetId = args.groupId ?? args.id;
        const record =
          (targetId ? groupRecords.find((g) => g.data.id === targetId) : undefined) ??
          (args.name ? groupRecords.find((g) => g.data.name.toLowerCase() === args.name!.toLowerCase()) : undefined);
        if (!record) throw new Error("SHOPPING_GROUP_NOT_FOUND");
        await repo.put(
          "shopping_group",
          shoppingGroupSchema,
          { ...record.data, updatedAt: now, deletedAt: now },
          { baseVersion: record.version, updatedAt: now, deletedAt: now },
        );
        return { deleted: record.data.id };
      }

      if (args.action === "upsert") {
        if (!args.name) throw new Error("GROUP_NAME_REQUIRED");
        if (!args.items?.length) throw new Error("GROUP_ITEMS_REQUIRED");
        const targetId = args.id ?? args.groupId;
        const existingRecord = targetId
          ? groupRecords.find((g) => g.data.id === targetId)
          : groupRecords.find((g) => g.data.name.toLowerCase() === args.name!.toLowerCase());

        let book = [...bookEntries];
        const linkedItems = args.items.map((raw) => {
          const it = { ...raw, aisle: raw.aisle === "otros" ? inferShoppingAisle(raw.name) : raw.aisle };
          const res = upsertPriceBookFromItem(book, { ...it, store: it.store ?? args.store ?? "exito" }, {
            source: it.estimatedPriceCop !== undefined ? "web" : undefined,
            priceCop: it.estimatedPriceCop,
            date: now,
          });
          book = res.book;
          return { ...it, priceBookId: res.entry?.id };
        });

        const nextGroup: ShoppingGroup = {
          ...(existingRecord?.data ?? {}),
          id: existingRecord?.data.id ?? targetId ?? crypto.randomUUID(),
          name: args.name,
          kind: args.kind ?? (args.steps?.length ? "recipe" : existingRecord?.data.kind ?? "group"),
          servings: args.servings ?? existingRecord?.data.servings,
          prepMinutes: args.prepMinutes ?? existingRecord?.data.prepMinutes,
          activeMinutes: args.activeMinutes ?? existingRecord?.data.activeMinutes,
          cookMinutes: args.cookMinutes ?? existingRecord?.data.cookMinutes,
          restMinutes: args.restMinutes ?? existingRecord?.data.restMinutes,
          effort: args.effort ?? existingRecord?.data.effort,
          mealType: args.mealType ?? existingRecord?.data.mealType,
          onePan: args.onePan ?? existingRecord?.data.onePan,
          equipment: args.equipment ?? existingRecord?.data.equipment,
          nutritionPerServing: args.nutritionPerServing ?? existingRecord?.data.nutritionPerServing,
          notes: args.notes ?? existingRecord?.data.notes,
          store: args.store ?? existingRecord?.data.store,
          tracks: args.tracks ?? existingRecord?.data.tracks,
          steps: args.steps ? args.steps.map(mapStepInput) : existingRecord?.data.steps,
          items: linkedItems,
          updatedAt: now,
          deletedAt: null,
        };

        await repo.put("shopping_group", shoppingGroupSchema, nextGroup, {
          baseVersion: existingRecord?.version ?? 0,
          updatedAt: now,
        });
        const cachedCount = await persistBookChanges(repo, bookRecords, book, now);
        return {
          group: nextGroup,
          estimatedTotalCop: calculateGroupTotalCop(nextGroup, book),
          priceBookUpdated: cachedCount,
        };
      }

      if (args.action === "save_from_current_list") {
        if (!args.name) throw new Error("GROUP_NAME_REQUIRED");
        const lists = await repo.list("shopping_list", shoppingListSchema);
        const activeItems = lists[0]?.data.items ?? [];
        let chosen = activeItems;
        if (args.itemIds?.length) {
          const idSet = new Set(args.itemIds);
          chosen = chosen.filter((i) => idSet.has(i.id));
        } else if (args.itemNames?.length) {
          const nameSet = new Set(args.itemNames.map((n) => n.toLowerCase()));
          chosen = chosen.filter((i) => nameSet.has(i.name.toLowerCase()));
        }
        if (!chosen.length) throw new Error("NO_MATCHING_LIST_ITEMS");

        const existingGroup = groupRecords.find(
          (g) => (args.id && g.data.id === args.id) || g.data.name.toLowerCase() === args.name!.toLowerCase(),
        );
        const created = createGroupFromItems(chosen, {
          id: existingGroup?.data.id ?? args.id,
          name: args.name,
          kind: args.kind,
          servings: args.servings,
          prepMinutes: args.prepMinutes,
          notes: args.notes,
          store: args.store,
          steps: args.steps?.map(mapStepInput),
          existingGroups: groupRecords.map((g) => g.data),
        });
        const nextGroup: ShoppingGroup = { ...created, updatedAt: now, deletedAt: null };
        await repo.put("shopping_group", shoppingGroupSchema, nextGroup, {
          baseVersion: existingGroup?.version ?? 0,
          updatedAt: now,
        });
        return {
          group: nextGroup,
          itemCount: nextGroup.items.length,
          estimatedTotalCop: calculateGroupTotalCop(nextGroup, bookEntries),
        };
      }

      const targetId = args.groupId ?? args.id;
      const target =
        (targetId ? groupRecords.find((g) => g.data.id === targetId)?.data : undefined) ??
        (args.name
          ? groupRecords.find((g) => g.data.name.toLowerCase() === args.name!.toLowerCase())?.data
          : undefined);
      if (!target) throw new Error("SHOPPING_GROUP_NOT_FOUND");

      const lists = await repo.list("shopping_list", shoppingListSchema);
      const existing = lists[0];
      const before = existing?.data.items ?? [];
      const excludePantryStaples = !args.includePantryStaples;
      const skippedPantryNames = excludePantryStaples
        ? target.items.filter((it) => it.pantryStaple).map((it) => it.name)
        : [];
      const merged = mergeGroupsIntoShoppingList(before, [target], bookEntries, {
        scale: args.scale,
        excludeNames: args.excludeNames,
        excludePantryStaples,
      });
      const nextList: ShoppingListState = {
        ...(existing?.data ?? { id: activeId }),
        items: merged,
        updatedAt: now,
        deletedAt: null,
      };
      await repo.put("shopping_list", shoppingListSchema, nextList, {
        baseVersion: existing?.version ?? 0,
        updatedAt: now,
      });
      return {
        appliedGroup: target.name,
        addedCount: Math.max(0, merged.length - before.length),
        totalItems: merged.length,
        skippedPantryNames,
      };
    },
  },
];
