import {
  priceBookSchema,
  type PriceBookEntry,
  type ShoppingGroup,
  type ShoppingItem,
} from "../schemas/shopping.ts";

export type ShoppingLine = ShoppingGroup["items"][number];
export const shoppingKey = (x: string) => x.trim().toLowerCase().replace(/\s+/g, " ");

export function classifySodium(mg?: number, serving?: number) {
  if (mg != null) return mg >= 300 ? "avoid" : mg <= 120 ? "good" : "watch";
  return serving == null ? "unknown" : serving <= 140 ? "good" : "watch";
}

export function getEffectivePrice(p: PriceBookEntry) {
  const priceCop = p.confirmedStorePriceCop ?? p.onlinePriceCop;
  const size = (p.packageSize ?? 1) * (["kg", "l"].includes(p.unit) ? 1000 : 1);
  return {
    priceCop,
    source:
      p.confirmedStorePriceCop != null
        ? ("store" as const)
        : priceCop != null
          ? ("web" as const)
          : ("none" as const),
    pricePer100Unit:
      priceCop != null && ["g", "kg", "ml", "l"].includes(p.unit)
        ? Math.round((priceCop * 100) / size)
        : undefined,
  };
}

export function recordPrice(
  p: PriceBookEntry,
  priceCop: number,
  source: "store" | "web",
  date = new Date().toISOString(),
) {
  const last = source === "store" ? p.confirmedStorePriceCop : p.onlinePriceCop;
  return {
    ...p,
    ...(source === "store"
      ? { confirmedStorePriceCop: priceCop, confirmedStorePriceAt: date }
      : { onlinePriceCop: priceCop, onlinePriceUpdatedAt: date }),
    priceHistory:
      last === priceCop
        ? p.priceHistory
        : [...p.priceHistory, { priceCop, source, date }].slice(-12),
  };
}

// Linked legacy rows counted packs but carried the unit of the contents.
export function purchaseUnit(x: ShoppingLine, p?: PriceBookEntry): ShoppingLine["unit"] {
  return p?.packageSize && x.priceBookId === p.id ? "paq" : x.unit;
}

export function same(a: ShoppingLine, b: ShoppingLine) {
  return (
    a.unit === b.unit &&
    (a.store ?? "exito") === (b.store ?? "exito") &&
    (a.priceBookId && b.priceBookId
      ? a.priceBookId === b.priceBookId
      : a.ean && b.ean
        ? a.ean === b.ean
        : shoppingKey(a.name) === shoppingKey(b.name))
  );
}

export function findPrice(x: ShoppingLine, book: PriceBookEntry[]) {
  return book.find((p) => {
    if (x.priceBookId) return p.id === x.priceBookId;
    if (x.plu && p.plu && x.plu === p.plu && (x.store ?? "exito") === p.store) return true;
    return same(x, { ...p, unit: p.packageSize ? "paq" : p.unit, quantity: 1 });
  });
}

export function upsertPriceBookFromItem(
  book: PriceBookEntry[],
  x: Partial<ShoppingItem> & { name: string },
  options?: { source?: "store" | "web"; priceCop?: number; date?: string },
) {
  const store = x.store ?? "exito";
  const existing =
    (x.priceBookId ? book.find((p) => p.id === x.priceBookId) : undefined) ??
    (x.ean ? book.find((p) => p.ean === x.ean && p.store === store) : undefined) ??
    (x.plu ? book.find((p) => p.plu === x.plu && p.store === store) : undefined) ??
    book.find((p) => shoppingKey(p.name) === shoppingKey(x.name) && p.store === store);

  const hasUsefulMeta =
    options?.priceCop != null ||
    x.confirmedPriceCop != null ||
    x.estimatedPriceCop != null ||
    x.listPriceCop != null ||
    !!x.plu ||
    !!x.ean ||
    !!x.brand ||
    !!x.imageUrl ||
    !!x.imageThumbUrl ||
    x.packageSize != null ||
    (x.aisle != null && x.aisle !== "otros") ||
    !!x.nutrition;

  if (!existing && !hasUsefulMeta) return { entry: undefined, book };

  const inferredPackageSize =
    x.packageSize ??
    ((x.unit === "g" || x.unit === "ml") &&
    x.quantity != null &&
    x.quantity > 0 &&
    (options?.priceCop != null || x.confirmedPriceCop != null || x.estimatedPriceCop != null)
      ? x.quantity
      : undefined);

  const baseUnit =
    inferredPackageSize != null && x.unit === "paq"
      ? existing?.unit ?? "g"
      : x.unit ?? existing?.unit ?? "und";
  let entry: PriceBookEntry = existing
    ? {
        ...existing,
        brand: x.brand ?? existing.brand,
        ean: x.ean ?? existing.ean,
        plu: x.plu ?? existing.plu,
        aisle: x.aisle && x.aisle !== "otros" ? x.aisle : existing.aisle,
        packageSize: inferredPackageSize ?? existing.packageSize,
        unit: existing.packageSize ? existing.unit : baseUnit,
        listPriceCop: x.listPriceCop ?? existing.listPriceCop,
        imageUrl: x.imageUrl ?? existing.imageUrl,
        imageThumbUrl: x.imageThumbUrl ?? existing.imageThumbUrl,
        nutrition: x.nutrition ?? existing.nutrition,
      }
    : priceBookSchema.parse({
        id: crypto.randomUUID(),
        name: x.name,
        brand: x.brand,
        ean: x.ean,
        plu: x.plu,
        store,
        aisle: x.aisle ?? "otros",
        unit: baseUnit,
        packageSize: inferredPackageSize,
        listPriceCop: x.listPriceCop,
        imageUrl: x.imageUrl,
        imageThumbUrl: x.imageThumbUrl,
        nutrition: x.nutrition,
      });

  const date = options?.date ?? new Date().toISOString();
  const explicitSource = options?.source;
  const priceCop = options?.priceCop ?? x.confirmedPriceCop ?? x.estimatedPriceCop;
  const resolvedSource: "store" | "web" | undefined =
    explicitSource ??
    (x.confirmedPriceCop != null || x.priceSource === "store"
      ? "store"
      : priceCop != null
        ? "web"
        : undefined);

  if (priceCop != null && resolvedSource) {
    entry = recordPrice(entry, priceCop, resolvedSource, date);
  }
  return { entry, book: [entry, ...book.filter((a) => a.id !== entry.id)] };
}

export function updateBook(book: PriceBookEntry[], x: ShoppingLine, price: number, source: "store" | "web") {
  const p = findPrice(x, book) ?? priceBookSchema.parse({ ...x, id: crypto.randomUUID() });
  const entry = recordPrice(p, price, source);
  return { entry, book: [entry, ...book.filter((a) => a.id !== entry.id)] };
}
