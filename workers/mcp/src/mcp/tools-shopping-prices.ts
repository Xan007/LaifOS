import {
  aisles,
  evaluateProductComparison,
  getEffectivePrice,
  inferShoppingAisle,
  nutritionSchema,
  priceBookSchema,
  stores,
  units,
  upsertPriceBookFromItem,
  userSettingsSchema,
  type PriceBookEntry,
} from "@laifos/core";
import { z } from "zod";
import type { McpToolDef } from "./tools.ts";
import { copInt, eanCode, persistBookChanges, pluCode } from "./tools-shopping-helpers.ts";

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

export const SHOPPING_PRICES_TOOLS: readonly McpToolDef[] = [
  {
    name: "laifos_price_book",
    title: "Libro de precios",
    description:
      "Busca (search) o guarda en lote (upsert) precios en caché. Consúltalo antes de buscar en web; nunca sobreescribe precios confirmados en tienda.",
    action: "write",
    entityType: "price_book",
    inputSchema: {
      type: "object",
      required: ["action"],
      properties: {
        action: { type: "string", enum: ["search", "upsert"], description: "search para consultar, upsert para guardar." },
        query: { type: "string", description: "Texto, marca, PLU o EAN a buscar." },
        store: { type: "string", enum: ["exito", "ara", "d1", "fruver", "otro"] },
        limit: { type: "integer", minimum: 1, maximum: 40 },
        items: {
          type: "array",
          description: "Productos a guardar o actualizar cuando action='upsert'.",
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
              packageSize: { type: "number", description: "Tamaño del empaque en g o ml." },
              unit: { type: "string", enum: ["und", "g", "kg", "ml", "l", "paq"] },
              imageUrl: { type: "string" },
              imageThumbUrl: { type: "string" },
              onlinePriceCop: { type: "integer" },
              listPriceCop: { type: "integer" },
              confirmedStorePriceCop: { type: "integer" },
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
          const resolvedAisle = item.aisle === "otros" ? inferShoppingAisle(item.name) : item.aisle;
          let res = upsertPriceBookFromItem(
            book,
            {
              name: item.name,
              brand: item.brand,
              store: item.store,
              plu: item.plu,
              ean: item.ean,
              aisle: resolvedAisle,
              packageSize: item.packageSize,
              unit: item.unit,
              imageUrl: item.imageUrl,
              imageThumbUrl: item.imageThumbUrl,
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
        .slice(0, args.limit)
        .map((p) => {
          const eff = getEffectivePrice(p);
          return {
            ...p,
            effectivePriceCop: eff.priceCop,
            effectivePriceSource: eff.source,
            pricePer100Unit: eff.pricePer100Unit,
          };
        });
      return { count: filtered.length, items: filtered };
    },
  },
  {
    name: "laifos_shopping_compare",
    title: "Comparar productos",
    description:
      "Compara 2 a 4 productos por precio por 100g/ml/und, proteína, sodio e historial real y devuelve un veredicto simple.",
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
              packCount: { type: "integer", minimum: 1, maximum: 100 },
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
              novaGroup: { type: "integer", enum: [1, 2, 3, 4] },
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
];
