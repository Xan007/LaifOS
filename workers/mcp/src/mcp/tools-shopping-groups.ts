import {
  activeId,
  aisles,
  calculateGroupTotalCop,
  createGroupFromItems,
  mergeGroupsIntoShoppingList,
  priceBookSchema,
  shoppingGroupSchema,
  shoppingListSchema,
  stores,
  units,
  upsertPriceBookFromItem,
  type ShoppingGroup,
  type ShoppingListState,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";
import { copInt, eanCode, persistBookChanges, pluCode } from "./tools-shopping-helpers.ts";

const groupItemInput = z.object({
  name: z.string().trim().min(1).max(160),
  quantity: z.number().positive().max(100000).default(1),
  unit: units.default("und"),
  aisle: aisles.default("otros"),
  store: stores.optional(),
  plu: pluCode,
  ean: eanCode,
  brand: z.string().trim().min(1).max(160).optional(),
  packageSize: z.number().finite().positive().optional(),
  imageUrl: z.string().url().optional(),
  imageThumbUrl: z.string().url().refine((u) => u.startsWith("https://"), "HTTPS required").optional(),
  estimatedPriceCop: copInt.optional(),
  listPriceCop: copInt.optional(),
  note: z.string().trim().min(1).max(160).optional(),
  lowSodiumSwap: z.string().trim().min(1).max(160).optional(),
});

const recipeStepInput = z.object({
  id: z.string().min(1).max(128).optional(),
  title: z.string().trim().min(1).max(120).optional(),
  text: z.string().trim().min(1).max(600),
  ingredients: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
  visualCue: z.string().trim().min(1).max(300).optional(),
  tip: z.string().trim().min(1).max(240).optional(),
  durationMinutes: z.number().int().min(1).max(1440).optional(),
});

const shoppingGroupsArgs = z.object({
  action: z.enum(["list", "upsert", "apply_to_list", "save_from_current_list", "delete"]).default("list"),
  groupId: z.string().min(1).max(128).optional(),
  id: z.string().min(1).max(128).optional(),
  name: z.string().trim().min(1).max(160).optional(),
  kind: z.enum(["group", "recipe"]).optional(),
  servings: z.number().positive().max(100).optional(),
  prepMinutes: z.number().int().min(1).max(1440).optional(),
  notes: z.string().trim().min(1).max(2000).optional(),
  store: stores.optional(),
  items: z.array(groupItemInput).max(80).optional(),
  steps: z.array(recipeStepInput).max(40).optional(),
  excludeNames: z.array(z.string().trim().min(1).max(160)).max(50).optional(),
  scale: z.number().positive().max(20).optional(),
  itemIds: z.array(z.string().min(1).max(128)).max(80).optional(),
  itemNames: z.array(z.string().trim().min(1).max(160)).max(80).optional(),
});

export const SHOPPING_GROUPS_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_shopping_groups",
    description:
      "Gestiona grupos y recetas de compras: listar con costo desde caché (list), crear/actualizar grupo o receta con pasos (upsert), cargar a la lista con escala y exclusiones (apply_to_list), guardar desde la lista actual (save_from_current_list) o borrar (delete).",
    action: "write",
    entityType: "shopping_group",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "upsert", "apply_to_list", "save_from_current_list", "delete"],
          default: "list",
        },
        groupId: { type: "string" },
        id: { type: "string" },
        name: { type: "string" },
        kind: { type: "string", enum: ["group", "recipe"] },
        servings: { type: "number" },
        prepMinutes: { type: "number" },
        notes: { type: "string" },
        store: { type: "string", enum: ["exito", "ara", "d1", "fruver", "otro"] },
        items: {
          type: "array",
          items: {
            type: "object",
            required: ["name"],
            properties: {
              name: { type: "string" },
              quantity: { type: "number" },
              unit: { type: "string", enum: ["und", "g", "kg", "ml", "l", "paq"] },
              aisle: {
                type: "string",
                enum: ["proteinas", "frutas_verduras", "despensa", "lacteos", "bebidas", "aseo", "panaderia", "otros"],
              },
              store: { type: "string", enum: ["exito", "ara", "d1", "fruver", "otro"] },
              plu: { type: "string" },
              ean: { type: "string" },
              brand: { type: "string" },
              packageSize: { type: "number" },
              estimatedPriceCop: { type: "number" },
              listPriceCop: { type: "number" },
              note: { type: "string" },
            },
          },
        },
        steps: {
          type: "array",
          items: {
            type: "object",
            required: ["text"],
            properties: {
              id: { type: "string" },
              text: { type: "string" },
              tip: { type: "string" },
              durationMinutes: { type: "number" },
            },
          },
        },
        excludeNames: { type: "array", items: { type: "string" } },
        scale: { type: "number" },
        itemIds: { type: "array", items: { type: "string" } },
        itemNames: { type: "array", items: { type: "string" } },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = shoppingGroupsArgs.parse(rawArgs ?? {});
      const [groupRecords, bookRecords] = await Promise.all([
        repo.list("shopping_group", shoppingGroupSchema),
        repo.list("price_book", priceBookSchema),
      ]);
      const bookEntries = bookRecords.map((r) => r.data);
      const now = new Date().toISOString();

      if (args.action === "list") {
        const lists = await repo.list("shopping_list", shoppingListSchema);
        const listItems = lists[0]?.data.items ?? [];
        const enriched = groupRecords.map((g) => ({
          ...g.data,
          kind: g.data.kind ?? (g.data.steps?.length ? "recipe" : "group"),
          estimatedTotalCop: calculateGroupTotalCop(g.data, bookEntries, listItems),
        }));
        return { count: enriched.length, groups: enriched };
      }

      if (args.action === "delete") {
        const targetId = args.groupId ?? args.id;
        const record = groupRecords.find((g) => g.data.id === targetId);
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
        const linkedItems = args.items.map((it) => {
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
          notes: args.notes ?? existingRecord?.data.notes,
          store: args.store ?? existingRecord?.data.store,
          steps: args.steps
            ? args.steps.map((s) => ({
                id: s.id ?? crypto.randomUUID(),
                ...(s.title ? { title: s.title } : {}),
                text: s.text,
                ...(s.ingredients?.length ? { ingredients: s.ingredients } : {}),
                ...(s.visualCue ? { visualCue: s.visualCue } : {}),
                ...(s.tip ? { tip: s.tip } : {}),
                ...(s.durationMinutes !== undefined ? { durationMinutes: s.durationMinutes } : {}),
              }))
            : existingRecord?.data.steps,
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
          steps: args.steps?.map((s) => ({
            id: s.id ?? crypto.randomUUID(),
            text: s.text,
            ...(s.tip ? { tip: s.tip } : {}),
            ...(s.durationMinutes !== undefined ? { durationMinutes: s.durationMinutes } : {}),
          })),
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
      const target = groupRecords.find((g) => g.data.id === targetId)?.data;
      if (!target) throw new Error("SHOPPING_GROUP_NOT_FOUND");

      const lists = await repo.list("shopping_list", shoppingListSchema);
      const existing = lists[0];
      const before = existing?.data.items ?? [];
      const merged = mergeGroupsIntoShoppingList(before, [target], bookEntries, {
        scale: args.scale,
        excludeNames: args.excludeNames,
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
      };
    },
  },
];
