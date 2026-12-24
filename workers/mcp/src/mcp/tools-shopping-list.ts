import {
  activeId,
  aisles,
  getEffectivePrice,
  priceBookSchema,
  shoppingListSchema,
  stores,
  units,
  upsertPriceBookFromItem,
  type PriceBookEntry,
  type ShoppingItem,
  type ShoppingListState,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";
import { copInt, eanCode, persistBookChanges, pluCode } from "./tools-shopping-helpers.ts";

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

export const SHOPPING_LIST_TOOLS: readonly McpToolDef[] = [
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
];
