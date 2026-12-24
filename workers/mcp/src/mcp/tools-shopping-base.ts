import {
  activeId,
  aisles,
  boundarySchema,
  calculateGroupTotalCop,
  createGroupFromItems,
  emotionCatalogItemSchema,
  evaluateProductComparison,
  getEffectivePrice,
  journalTemplateSchema,
  mergeGroupsIntoShoppingList,
  nutritionSchema,
  phraseSchema,
  priceBookSchema,
  shoppingGroupSchema,
  shoppingListSchema,
  stores,
  units,
  upsertPriceBookFromItem,
  userSettingsSchema,
  type PriceBookEntry,
  type ShoppingGroup,
  type ShoppingItem,
  type ShoppingListState,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";

const copInt = z.number().int().min(0).max(999999999);
const eanCode = z.string().regex(/^(?:\d{8}|\d{12,14})$/).optional();
const pluCode = z.string().trim().min(1).max(32).optional();

const shoppingMutateArgs = z.object({
  budgetCop: copInt.optional(),
  addItems: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160),
        quantity: z.number().positive().max(100000).default(1),
        unit: units.default("und"),
        aisle: aisles.default("otros"),
        store: stores.default("exito"),
        estimatedPriceCop: copInt.optional(),
        listPriceCop: copInt.optional(),
        priceSource: z.enum(["web", "store"]).optional(),
        plu: pluCode,
        ean: eanCode,
        brand: z.string().trim().min(1).max(160).optional(),
        packageSize: z.number().finite().positive().optional(),
        imageUrl: z.string().url().optional(),
        imageThumbUrl: z.string().url().refine((u) => u.startsWith("https://"), "HTTPS required").optional(),
        groupId: z.string().min(1).max(128).optional(),
        groupName: z.string().trim().min(1).max(160).optional(),
        note: z.string().trim().min(1).max(160).optional(),
        lowSodiumSwap: z.string().trim().min(1).max(160).optional(),
      }),
    )
    .max(50)
    .optional(),
  confirmPrices: z
    .array(
      z.object({
        itemId: z.string().min(1).max(128),
        confirmedPriceCop: copInt,
      }),
    )
    .max(50)
    .optional(),
  toggleInCartIds: z.array(z.string().min(1).max(128)).max(50).optional(),
  removeItemIds: z.array(z.string().min(1).max(128)).max(50).optional(),
  clearCart: z.boolean().optional(),
});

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

const priceBookUpsertItem = z.object({
  name: z.string().trim().min(1).max(160),
  brand: z.string().trim().min(1).max(160).optional(),
  store: stores.default("exito"),
  plu: pluCode,
  ean: eanCode,
  aisle: aisles.default("otros"),
  packageSize: z.number().finite().positive().optional(),
  unit: units.default("und"),
  imageUrl: z.string().url().optional(),
  imageThumbUrl: z.string().url().refine((u) => u.startsWith("https://"), "HTTPS required").optional(),
  onlinePriceCop: copInt.optional(),
  listPriceCop: copInt.optional(),
  confirmedStorePriceCop: copInt.optional(),
  nutrition: nutritionSchema.optional(),
});

const priceBookArgs = z.object({
  action: z.enum(["search", "upsert"]).default("search"),
  query: z.string().max(120).optional(),
  store: stores.optional(),
  limit: z.number().int().min(1).max(40).default(20),
  items: z.array(priceBookUpsertItem).min(1).max(50).optional(),
});

const shoppingCompareArgs = z.object({
  candidates: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(160).optional(),
        priceCop: copInt.refine((n) => n > 0, "priceCop must be > 0"),
        listPriceCop: copInt.optional(),
        quantity: z.number().positive().max(100000),
        packCount: z.number().int().min(1).max(100).optional(),
        unit: units,
        aisle: aisles.optional(),
        store: stores.optional(),
        ean: eanCode,
        sodiumMgPer100g: z.number().nonnegative().optional(),
        proteinGPer100g: z.number().nonnegative().optional(),
        sugarsGPer100g: z.number().nonnegative().optional(),
        novaGroup: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4)]).optional(),
      }),
    )
    .min(2)
    .max(4),
});

const baseUpsertArgs = z.object({
  kind: z.enum(["phrase", "boundary", "emotion"]),
  id: z.string().min(1).max(128).optional(),
  text: z.string().trim().min(1).max(320).optional(),
  category: z.enum(["self", "others"]).optional(),
  active: z.boolean().optional(),
  delete: z.boolean().optional(),
});

async function persistBookChanges(
  repo: Parameters<McpToolDef["execute"]>[0],
  existingRecords: Array<{ data: PriceBookEntry; version: number }>,
  nextBook: PriceBookEntry[],
  now: string,
) {
  const byId = new Map(existingRecords.map((r) => [r.data.id, r]));
  let updatedCount = 0;
  for (const entry of nextBook) {
    const prev = byId.get(entry.id);
    if (!prev || JSON.stringify(prev.data) !== JSON.stringify(entry)) {
      await repo.put("price_book", priceBookSchema, { ...entry, updatedAt: now, deletedAt: null }, {
        baseVersion: prev?.version ?? 0,
        updatedAt: now,
      });
      updatedCount++;
    }
  }
  return updatedCount;
}

export const SHOPPING_AND_BASE_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_shopping_get",
    description: "Obtiene tu lista de compras activa (ítems, estado en carrito, presupuesto y totales).",
    action: "read",
    entityType: "shopping_list",
    inputSchema: { type: "object", properties: {} },
    execute: async (repo) => {
      const lists = await repo.list("shopping_list", shoppingListSchema);
      const list = lists[0]?.data ?? null;
      if (!list) return { list: null, pendingCount: 0, inCartCount: 0 };
      return {
        list,
        pendingCount: list.items.filter((i) => !i.inCart).length,
        inCartCount: list.items.filter((i) => i.inCart).length,
      };
    },
  },
  {
    name: "laifos_shopping_mutate",
    description:
      "Actualiza tu lista de compras en un solo paso atómico: añadir ítems (con precio web/tienda, PLU, listPriceCop, packageSize, groupName y auto-caché en PriceBook), confirmar precios reales en tienda, marcar en carrito, eliminar ítems, limpiar carrito o cambiar presupuesto.",
    action: "write",
    entityType: "shopping_list",
    inputSchema: {
      type: "object",
      properties: {
        budgetCop: { type: "number" },
        addItems: {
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
              estimatedPriceCop: { type: "number" },
              listPriceCop: { type: "number" },
              priceSource: { type: "string", enum: ["web", "store"] },
              plu: { type: "string" },
              ean: { type: "string" },
              brand: { type: "string" },
              packageSize: { type: "number" },
              groupId: { type: "string" },
              groupName: { type: "string" },
              note: { type: "string" },
              lowSodiumSwap: { type: "string" },
            },
          },
        },
        confirmPrices: {
          type: "array",
          items: {
            type: "object",
            required: ["itemId", "confirmedPriceCop"],
            properties: {
              itemId: { type: "string" },
              confirmedPriceCop: { type: "number" },
            },
          },
        },
        toggleInCartIds: { type: "array", items: { type: "string" } },
        removeItemIds: { type: "array", items: { type: "string" } },
        clearCart: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = shoppingMutateArgs.parse(rawArgs);
      const [lists, bookRecords] = await Promise.all([
        repo.list("shopping_list", shoppingListSchema),
        repo.list("price_book", priceBookSchema),
      ]);
      const existing = lists[0];
      const now = new Date().toISOString();
      let book: PriceBookEntry[] = bookRecords.map((r) => r.data);

      let items: ShoppingItem[] = existing ? [...existing.data.items] : [];
      if (args.removeItemIds?.length) {
        const removeSet = new Set(args.removeItemIds);
        items = items.filter((i) => !removeSet.has(i.id));
      }
      if (args.toggleInCartIds?.length) {
        const toggleSet = new Set(args.toggleInCartIds);
        items = items.map((i) => (toggleSet.has(i.id) ? { ...i, inCart: !i.inCart } : i));
      }
      if (args.confirmPrices?.length) {
        const confirmMap = new Map(args.confirmPrices.map((c) => [c.itemId, c.confirmedPriceCop]));
        items = items.map((i) => {
          const confirmed = confirmMap.get(i.id);
          if (confirmed === undefined) return i;
          const res = upsertPriceBookFromItem(book, i, { source: "store", priceCop: confirmed, date: now });
          book = res.book;
          return {
            ...i,
            priceBookId: res.entry?.id ?? i.priceBookId,
            confirmedPriceCop: confirmed,
            estimatedPriceCop: confirmed,
            priceSource: "store" as const,
          };
        });
      }
      if (args.clearCart) {
        items = items.filter((i) => !i.inCart);
      }
      if (args.addItems?.length) {
        for (const item of args.addItems) {
          const explicitSource = item.priceSource ?? (item.estimatedPriceCop !== undefined ? "web" : undefined);
          const upserted = upsertPriceBookFromItem(book, item, {
            source: explicitSource,
            priceCop: item.estimatedPriceCop,
            date: now,
          });
          book = upserted.book;
          const entry = upserted.entry;
          const effective = entry ? getEffectivePrice(entry) : undefined;
          const priceCop = effective?.priceCop ?? item.estimatedPriceCop;
          const priceSource =
            effective && effective.priceCop != null
              ? effective.source
              : item.estimatedPriceCop !== undefined
                ? (item.priceSource ?? "web")
                : "none";

          items.push({
            id: crypto.randomUUID(),
            name: item.name,
            quantity: item.quantity,
            unit: item.unit,
            aisle: item.aisle,
            store: item.store,
            ...(entry ? { priceBookId: entry.id } : {}),
            ...(priceCop !== undefined ? { estimatedPriceCop: priceCop } : {}),
            ...(priceSource === "store" && priceCop !== undefined ? { confirmedPriceCop: priceCop } : {}),
            ...(item.listPriceCop !== undefined ? { listPriceCop: item.listPriceCop } : {}),
            ...(item.plu ? { plu: item.plu } : {}),
            ...(item.ean ? { ean: item.ean } : {}),
            ...(item.brand ? { brand: item.brand } : {}),
            ...(item.packageSize !== undefined ? { packageSize: item.packageSize } : {}),
            ...(item.groupId ? { groupId: item.groupId, sourceGroupId: item.groupId } : {}),
            ...(item.groupName ? { groupName: item.groupName, recipeTag: item.groupName } : {}),
            ...(item.note ? { note: item.note } : {}),
            ...(item.lowSodiumSwap ? { lowSodiumSwap: item.lowSodiumSwap } : {}),
            priceSource,
            inCart: false,
          });
        }
      }

      const nextList: ShoppingListState = {
        ...(existing?.data ?? { id: activeId }),
        ...(args.budgetCop !== undefined ? { budgetCop: args.budgetCop } : {}),
        items,
        updatedAt: now,
        deletedAt: null,
      };
      await repo.put("shopping_list", shoppingListSchema, nextList, {
        baseVersion: existing?.version ?? 0,
        updatedAt: now,
      });
      const cachedCount = await persistBookChanges(repo, bookRecords, book, now);
      return {
        totalItems: items.length,
        pendingCount: items.filter((i) => !i.inCart).length,
        priceBookUpdated: cachedCount,
        items,
      };
    },
  },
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
        items: { type: "array", items: { type: "object" } },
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
        const enriched = groupRecords.map((g) => ({
          ...g.data,
          kind: g.data.kind ?? (g.data.steps?.length ? "recipe" : "group"),
          estimatedTotalCop: calculateGroupTotalCop(g.data, bookEntries),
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
          return {
            ...it,
            priceBookId: res.entry?.id,
          };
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
                text: s.text,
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

      // apply_to_list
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
  {
    name: "laifos_price_book",
    description:
      "Consulta (action='search') o actualiza en lote (action='upsert') tu libro de precios (caché de productos con precios web/tienda, PLU, EAN, tamaño, pasillo y nutrición). Respeta siempre precios confirmados en tienda.",
    action: "write",
    entityType: "price_book",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["search", "upsert"], default: "search" },
        query: { type: "string" },
        store: { type: "string", enum: ["exito", "ara", "d1", "fruver", "otro"] },
        limit: { type: "number" },
        items: {
          type: "array",
          items: {
            type: "object",
            required: ["name"],
            properties: {
              name: { type: "string" },
              brand: { type: "string" },
              store: { type: "string", enum: ["exito", "ara", "d1", "fruver", "otro"] },
              plu: { type: "string" },
              ean: { type: "string" },
              aisle: {
                type: "string",
                enum: ["proteinas", "frutas_verduras", "despensa", "lacteos", "bebidas", "aseo", "panaderia", "otros"],
              },
              packageSize: { type: "number" },
              unit: { type: "string", enum: ["und", "g", "kg", "ml", "l", "paq"] },
              onlinePriceCop: { type: "number" },
              listPriceCop: { type: "number" },
              confirmedStorePriceCop: { type: "number" },
            },
          },
        },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = priceBookArgs.parse(rawArgs ?? {});
      const entries = await repo.list("price_book", priceBookSchema);

      if (args.action === "upsert") {
        if (!args.items?.length) throw new Error("PRICE_BOOK_ITEMS_REQUIRED");
        const now = new Date().toISOString();
        let book = entries.map((e) => e.data);
        const touched: PriceBookEntry[] = [];

        for (const item of args.items) {
          let res = upsertPriceBookFromItem(
            book,
            {
              name: item.name,
              brand: item.brand,
              store: item.store,
              plu: item.plu,
              ean: item.ean,
              aisle: item.aisle,
              packageSize: item.packageSize,
              unit: item.unit,
              listPriceCop: item.listPriceCop,
              nutrition: item.nutrition,
            },
            item.onlinePriceCop !== undefined ? { source: "web", priceCop: item.onlinePriceCop, date: now } : { date: now },
          );
          book = res.book;
          if (item.confirmedStorePriceCop !== undefined && res.entry) {
            res = upsertPriceBookFromItem(book, res.entry, {
              source: "store",
              priceCop: item.confirmedStorePriceCop,
              date: now,
            });
            book = res.book;
          }
          if (res.entry) touched.push(res.entry);
        }

        const updatedCount = await persistBookChanges(repo, entries, book, now);
        return { upsertedCount: updatedCount, items: touched };
      }

      const q = args.query?.trim().toLowerCase();
      const filtered = entries
        .map((e) => e.data)
        .filter((p) => {
          if (args.store && p.store !== args.store) return false;
          if (q && !`${p.name}\n${p.brand ?? ""}\n${p.plu ?? ""}\n${p.ean ?? ""}`.toLowerCase().includes(q)) return false;
          return true;
        })
        .slice(0, args.limit);
      return { count: filtered.length, items: filtered };
    },
  },
  {
    name: "laifos_shopping_compare",
    description:
      "Compara de 2 a 4 productos (precio real por 100g/100ml/und, costo por 10g de proteína, sodio/nutrición e historial real en tu PriceBook) y devuelve un veredicto anti-estrés claro.",
    action: "read",
    entityType: "price_book",
    inputSchema: {
      type: "object",
      required: ["candidates"],
      properties: {
        candidates: {
          type: "array",
          minItems: 2,
          maxItems: 4,
          items: {
            type: "object",
            required: ["priceCop", "quantity", "unit"],
            properties: {
              name: { type: "string" },
              priceCop: { type: "number" },
              listPriceCop: { type: "number" },
              quantity: { type: "number" },
              packCount: { type: "number" },
              unit: { type: "string", enum: ["und", "g", "kg", "ml", "l", "paq"] },
              aisle: {
                type: "string",
                enum: ["proteinas", "frutas_verduras", "despensa", "lacteos", "bebidas", "aseo", "panaderia", "otros"],
              },
              store: { type: "string", enum: ["exito", "ara", "d1", "fruver", "otro"] },
              ean: { type: "string" },
              sodiumMgPer100g: { type: "number" },
              proteinGPer100g: { type: "number" },
              sugarsGPer100g: { type: "number" },
              novaGroup: { type: "number", enum: [1, 2, 3, 4] },
            },
          },
        },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = shoppingCompareArgs.parse(rawArgs);
      const [bookRecords, settings] = await Promise.all([
        repo.list("price_book", priceBookSchema),
        repo.get("user_settings", userSettingsSchema, "settings"),
      ]);
      const candidates = args.candidates.map((c, idx) => ({
        id: `opt-${idx + 1}`,
        label: c.name,
        priceCop: c.priceCop,
        listPriceCop: c.listPriceCop,
        quantity: c.quantity,
        packCount: c.packCount,
        unit: c.unit,
        aisle: c.aisle,
        store: c.store,
        ean: c.ean,
        nutrition:
          c.sodiumMgPer100g != null ||
          c.proteinGPer100g != null ||
          c.sugarsGPer100g != null ||
          c.novaGroup != null
            ? {
                sodiumMgPer100g: c.sodiumMgPer100g,
                proteinGPer100g: c.proteinGPer100g,
                sugarsGPer100g: c.sugarsGPer100g,
                novaGroup: c.novaGroup,
              }
            : undefined,
      }));
      return evaluateProductComparison(
        candidates,
        bookRecords.map((r) => r.data),
        settings?.data.shopping,
      );
    },
  },
  {
    name: "laifos_base_get",
    description:
      "Obtiene 'Mi base' completa: tus frases, tus límites, catálogo de emociones, plantillas del diario y preferencias de tono (sin API keys).",
    action: "read",
    entityType: "my_base",
    inputSchema: { type: "object", properties: {} },
    execute: async (repo) => {
      const [phrases, boundaries, emotions, templates, settings] = await Promise.all([
        repo.list("phrase", phraseSchema),
        repo.list("boundary", boundarySchema),
        repo.list("emotion_item", emotionCatalogItemSchema),
        repo.list("journal_template", journalTemplateSchema),
        repo.get("user_settings", userSettingsSchema, "settings"),
      ]);

      const safeSettings = settings
        ? {
            theme: settings.data.theme,
            assistantName: settings.data.assistantName,
            assistantTone: settings.data.assistantTone,
            companionName: settings.data.companion.name,
            customTriggerTags: settings.data.customTriggerTags ?? [],
          }
        : null;

      return {
        phrases: phrases.map((p) => p.data),
        boundaries: boundaries.map((b) => b.data).sort((a, b) => a.order - b.order),
        emotions: emotions.map((e) => e.data),
        journalTemplates: templates.map((t) => t.data),
        preferences: safeSettings,
      };
    },
  },
  {
    name: "laifos_base_upsert",
    description: "Crea, edita, activa/desactiva o borra una frase, un límite personal o una emoción del catálogo.",
    action: "write",
    entityType: "my_base",
    inputSchema: {
      type: "object",
      required: ["kind"],
      properties: {
        kind: { type: "string", enum: ["phrase", "boundary", "emotion"] },
        id: { type: "string" },
        text: { type: "string" },
        category: { type: "string", enum: ["self", "others"], description: "Solo para kind='boundary'." },
        active: { type: "boolean" },
        delete: { type: "boolean" },
      },
    },
    execute: async (repo, rawArgs) => {
      const args = baseUpsertArgs.parse(rawArgs);
      const now = new Date().toISOString();

      if (args.kind === "phrase") {
        if (args.id) {
          const existing = await repo.get("phrase", phraseSchema, args.id);
          if (!existing) throw new Error("PHRASE_NOT_FOUND");
          const deletedAt = args.delete ? now : null;
          const updated = {
            ...existing.data,
            text: args.text ?? existing.data.text,
            active: args.active ?? existing.data.active,
            updatedAt: now,
            deletedAt,
          };
          await repo.put("phrase", phraseSchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
          return { updated };
        }
        if (!args.text) throw new Error("TEXT_REQUIRED");
        const created = {
          id: crypto.randomUUID(),
          text: args.text,
          active: args.active ?? true,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
        await repo.put("phrase", phraseSchema, created, { baseVersion: 0, updatedAt: now });
        return { created };
      }

      if (args.kind === "boundary") {
        if (args.id) {
          const existing = await repo.get("boundary", boundarySchema, args.id);
          if (!existing) throw new Error("BOUNDARY_NOT_FOUND");
          const deletedAt = args.delete ? now : null;
          const updated = {
            ...existing.data,
            category: args.category ?? existing.data.category,
            text: args.text ?? existing.data.text,
            active: args.active ?? existing.data.active,
            updatedAt: now,
            deletedAt,
          };
          await repo.put("boundary", boundarySchema, updated, { baseVersion: existing.version, updatedAt: now, deletedAt });
          return { updated };
        }
        if (!args.text) throw new Error("TEXT_REQUIRED");
        const all = await repo.list("boundary", boundarySchema);
        const created = {
          id: crypto.randomUUID(),
          category: args.category ?? "self",
          text: args.text,
          active: args.active ?? true,
          order: all.length,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        };
        await repo.put("boundary", boundarySchema, created, { baseVersion: 0, updatedAt: now });
        return { created };
      }

      if (args.id && args.delete) {
        const existing = await repo.get("emotion_item", emotionCatalogItemSchema, args.id);
        if (!existing) throw new Error("EMOTION_NOT_FOUND");
        const updated = { ...existing.data, deletedAt: now };
        await repo.put("emotion_item", emotionCatalogItemSchema, updated, {
          baseVersion: existing.version,
          updatedAt: now,
          deletedAt: now,
        });
        return { deleted: args.id };
      }
      if (!args.text) throw new Error("TEXT_REQUIRED");
      const created = {
        id: crypto.randomUUID(),
        label: args.text.slice(0, 60),
        createdAt: now,
        deletedAt: null,
      };
      await repo.put("emotion_item", emotionCatalogItemSchema, created, { baseVersion: 0, updatedAt: now });
      return { created };
    },
  },
];
