import {
  activeId,
  aisles,
  computeShoppingSummary,
  getEffectivePrice,
  inferShoppingAisle,
  isPackageWeightUnit,
  planSchema,
  priceBookSchema,
  same,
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
        planId: z.string().min(1).max(128).optional(),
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
    title: "Leer lista de compras",
    description:
      "Lee la lista activa de compras con presupuesto, ítems en carrito y totales. Úsalo antes de editar; para modificar usa laifos_shopping_mutate.",
    action: "read",
    entityType: "shopping_list",
    inputSchema: { type: "object", properties: {} },
    execute: async (repo) => {
      const lists = await repo.list("shopping_list", shoppingListSchema);
      const list = lists[0]?.data ?? null;
      if (!list) {
        return {
          list: null,
          pendingCount: 0,
          inCartCount: 0,
          summary: computeShoppingSummary([]),
        };
      }
      return {
        list,
        pendingCount: list.items.filter((i) => !i.inCart).length,
        inCartCount: list.items.filter((i) => i.inCart).length,
        summary: computeShoppingSummary(list.items, list.budgetCop),
      };
    },
  },
  {
    name: "laifos_shopping_mutate",
    title: "Editar lista de compras",
    description:
      "Edita la lista activa en un paso atómico: añadir sin duplicar, confirmar precios en tienda, marcar carrito, quitar o cambiar presupuesto. Para una compra acordada desde Planes incluye planId en addItems. Para recetas usa laifos_shopping_groups.",
    action: "write",
    entityType: "shopping_list",
    inputSchema: {
      type: "object",
      properties: {
        budgetCop: { type: "integer", description: "Presupuesto total entero en COP (ej. 85000)." },
        addItems: {
          type: "array",
          description: "Ítems a agregar o sumar sin duplicar.",
          items: {
            type: "object",
            required: ["name"],
            properties: {
              name: { type: "string", description: "Nombre corto del producto." },
              quantity: { type: "number", description: "Cantidad numérica (por defecto 1)." },
              unit: { type: "string", enum: ["und", "g", "kg", "ml", "l", "paq"] },
              aisle: {
                type: "string",
                enum: ["proteinas", "frutas_verduras", "despensa", "lacteos", "bebidas", "aseo", "panaderia", "otros"],
              },
              store: { type: "string", enum: ["exito", "ara", "d1", "fruver", "otro"] },
              estimatedPriceCop: {
                type: "integer",
                description: "Precio entero en COP por paquete/bolsa o unidad (nunca por gramo).",
              },
              listPriceCop: { type: "integer", description: "Precio regular sin descuento en COP." },
              priceSource: { type: "string", enum: ["web", "store"] },
              plu: { type: "string" },
              ean: { type: "string" },
              brand: { type: "string" },
              packageSize: { type: "number", description: "Tamaño del empaque en g o ml (ej. 500)." },
              imageUrl: { type: "string" },
              imageThumbUrl: { type: "string" },
              planId: { type: "string", description: "ID del plan de origen. Confirma el vínculo antes de añadir." },
              groupId: { type: "string" },
              groupName: { type: "string" },
              note: { type: "string" },
              lowSodiumSwap: { type: "string" },
            },
          },
        },
        confirmPrices: {
          type: "array",
          description: "Precios reales confirmados en tienda (actualiza lista y caché).",
          items: {
            type: "object",
            required: ["itemId", "confirmedPriceCop"],
            properties: {
              itemId: { type: "string" },
              confirmedPriceCop: { type: "integer", description: "Precio real pagado por paquete/unidad en COP." },
            },
          },
        },
        toggleInCartIds: { type: "array", items: { type: "string" } },
        removeItemIds: { type: "array", items: { type: "string" } },
        clearCart: { type: "boolean", description: "Si es true, retira todos los ítems marcados en carrito." },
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
          const convertingWeight = isPackageWeightUnit(i.unit) && i.quantity > 0;
          const inferredPackSize = convertingWeight && i.packageSize == null ? i.quantity : i.packageSize;
          const res = upsertPriceBookFromItem(
            book,
            { ...i, packageSize: inferredPackSize },
            { source: "store", priceCop: confirmed, date: now },
          );
          book = res.book;
          const linkedPackSize = res.entry?.packageSize ?? inferredPackSize;
          const packPatch =
            convertingWeight && res.entry?.id && linkedPackSize
              ? {
                  unit: "paq" as const,
                  quantity: Math.max(1, Math.ceil(i.quantity / linkedPackSize)),
                  packageSize: linkedPackSize,
                }
              : { packageSize: inferredPackSize };
          return {
            ...i,
            ...packPatch,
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
        const planIds = new Set(args.addItems.map(item => item.planId).filter(Boolean));
        for (const id of planIds) {
          if (id && !(await repo.get("plan", planSchema, id))) throw new Error("PLAN_NOT_FOUND");
        }
        for (const rawItem of args.addItems) {
          const resolvedAisle = rawItem.aisle === "otros" ? inferShoppingAisle(rawItem.name) : rawItem.aisle;
          const item = { ...rawItem, aisle: resolvedAisle };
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

          const candidate: ShoppingItem = {
            id: crypto.randomUUID(),
            name: item.name,
            planId: item.planId,
            quantity: item.quantity,
            unit: item.unit,
            aisle: entry?.aisle && entry.aisle !== "otros" ? entry.aisle : item.aisle,
            store: item.store,
            ...(entry ? { priceBookId: entry.id } : {}),
            ...(priceCop !== undefined ? { estimatedPriceCop: priceCop } : {}),
            ...(priceSource === "store" && priceCop !== undefined ? { confirmedPriceCop: priceCop } : {}),
            ...(item.listPriceCop !== undefined ? { listPriceCop: item.listPriceCop } : {}),
            ...(item.plu ? { plu: item.plu } : {}),
            ...(item.ean ? { ean: item.ean } : {}),
            ...(item.brand ? { brand: item.brand } : {}),
            ...(item.packageSize !== undefined ? { packageSize: item.packageSize } : {}),
            ...(item.imageUrl ? { imageUrl: item.imageUrl } : {}),
            ...(item.imageThumbUrl ? { imageThumbUrl: item.imageThumbUrl } : {}),
            ...(item.groupId ? { groupId: item.groupId, sourceGroupId: item.groupId } : {}),
            ...(item.groupName ? { groupName: item.groupName, recipeTag: item.groupName } : {}),
            ...(item.note ? { note: item.note } : {}),
            ...(item.lowSodiumSwap ? { lowSodiumSwap: item.lowSodiumSwap } : {}),
            priceSource,
            inCart: false,
          };

          const existingIdx = items.findIndex((curr) => (!candidate.planId || !curr.planId || curr.planId === candidate.planId) && same(curr, candidate));
          if (existingIdx >= 0) {
            const prev = items[existingIdx]!;
            items[existingIdx] = {
              ...prev,
              planId: prev.planId ?? candidate.planId,
              quantity: Number((prev.quantity + candidate.quantity).toFixed(3)),
              inCart: false,
              priceBookId: candidate.priceBookId ?? prev.priceBookId,
              estimatedPriceCop: prev.confirmedPriceCop ?? candidate.estimatedPriceCop ?? prev.estimatedPriceCop,
              confirmedPriceCop: prev.confirmedPriceCop ?? candidate.confirmedPriceCop,
              priceSource: prev.confirmedPriceCop != null ? "store" : candidate.priceSource !== "none" ? candidate.priceSource : prev.priceSource,
              listPriceCop: candidate.listPriceCop ?? prev.listPriceCop,
              imageUrl: candidate.imageUrl ?? prev.imageUrl,
              imageThumbUrl: candidate.imageThumbUrl ?? prev.imageThumbUrl,
              groupId: prev.groupId ?? candidate.groupId,
              groupName: prev.groupName ?? candidate.groupName,
              sourceGroupId: prev.sourceGroupId ?? candidate.sourceGroupId,
              recipeTag: prev.recipeTag ?? candidate.recipeTag,
              lowSodiumSwap: candidate.lowSodiumSwap ?? prev.lowSodiumSwap,
              note: candidate.note ?? prev.note,
            };
          } else {
            items.push(candidate);
          }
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
        summary: computeShoppingSummary(items, nextList.budgetCop),
        items,
      };
    },
  },
];
