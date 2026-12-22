import {
  shoppingItemSchema,
  priceBookSchema,
  type ShoppingGroup,
  type ShoppingItem,
  type ShoppingListState,
  type PriceBookEntry,
} from '../schemas/shopping.ts';
export const activeId = 'shopping-active';
export function classifySodium(mg?: number, serving?: number) {
  if (mg != null) return mg >= 300 ? 'avoid' : mg <= 120 ? 'good' : 'watch';
  return serving == null ? 'unknown' : serving <= 140 ? 'good' : 'watch';
}
export function getEffectivePrice(p: PriceBookEntry) {
  const priceCop = p.confirmedStorePriceCop ?? p.onlinePriceCop;
  const size = (p.packageSize ?? 1) * (['kg', 'l'].includes(p.unit) ? 1000 : 1);
  return {
    priceCop,
    source:
      p.confirmedStorePriceCop != null ? ('store' as const) : priceCop != null ? ('web' as const) : ('none' as const),
    pricePer100Unit:
      priceCop != null && ['g', 'kg', 'ml', 'l'].includes(p.unit) ? Math.round((priceCop * 100) / size) : undefined,
  };
}
export function recordPrice(
  p: PriceBookEntry,
  priceCop: number,
  source: 'store' | 'web',
  date = new Date().toISOString(),
) {
  const last = source === 'store' ? p.confirmedStorePriceCop : p.onlinePriceCop;
  return {
    ...p,
    ...(source === 'store'
      ? { confirmedStorePriceCop: priceCop, confirmedStorePriceAt: date }
      : { onlinePriceCop: priceCop, onlinePriceUpdatedAt: date }),
    priceHistory: last === priceCop ? p.priceHistory : [...p.priceHistory, { priceCop, source, date }].slice(-12),
  };
}
type Line = ShoppingGroup['items'][number];
const key = (x: string) => x.trim().toLowerCase().replace(/\s+/g, ' ');
// Linked legacy rows counted packs but carried the unit of the contents.
export function purchaseUnit(x: Line, p?: PriceBookEntry): Line['unit'] {
  return p?.packageSize && x.priceBookId === p.id ? 'paq' : x.unit;
}
export function same(a: Line, b: Line) {
  return (
    a.unit === b.unit &&
    (a.store ?? 'exito') === (b.store ?? 'exito') &&
    (a.priceBookId && b.priceBookId
      ? a.priceBookId === b.priceBookId
      : a.ean && b.ean
        ? a.ean === b.ean
        : key(a.name) === key(b.name))
  );
}
export function findPrice(x: Line, book: PriceBookEntry[]) {
  return book.find((p) =>
    x.priceBookId ? p.id === x.priceBookId : same(x, { ...p, unit: p.packageSize ? 'paq' : p.unit, quantity: 1 }),
  );
}
export function mergeGroupsIntoShoppingList(
  current: ShoppingItem[],
  groups: ShoppingGroup[],
  book: PriceBookEntry[],
) {
  const list = current.map((x) => ({ ...x, unit: purchaseUnit(x, findPrice(x, book)) }));
  for (const g of groups)
    for (const raw of g.items) {
      const x = { ...raw, store: raw.store ?? g.store ?? 'exito' };
      const p = findPrice(x, book),
        price = p && getEffectivePrice(p);
      const item = shoppingItemSchema.parse({
        ...x,
        inCart: false,
        unit: purchaseUnit(x, p),
        id: crypto.randomUUID(),
        sourceGroupId: g.id,
        priceBookId: p?.id ?? x.priceBookId,
        nutrition: p?.nutrition,
        ean: p?.ean ?? x.ean,
        estimatedPriceCop: price?.priceCop ?? x.estimatedPriceCop,
        priceSource: price?.source ?? 'none',
      });
      const match = list.find((i) => same(i, item));
      if (match) {
        match.quantity += x.quantity;
        match.inCart = false;
      } else list.push(item);
    }
  return list;
}
export function computeShoppingSummary(items: ShoppingItem[], budgetCop?: number) {
  let estimatedTotalCop = 0,
    inCartTotalCop = 0,
    unpricedCount = 0,
    checkedCount = 0;
  for (const x of items) {
    const price = x.confirmedPriceCop ?? x.estimatedPriceCop;
    if (price == null) unpricedCount++;
    const amount = Math.round((price ?? 0) * x.quantity);
    estimatedTotalCop += amount;
    if (x.inCart) {
      inCartTotalCop += amount;
      checkedCount++;
    }
  }
  return {
    estimatedTotalCop,
    inCartTotalCop,
    remainingBudgetCop: budgetCop == null ? undefined : budgetCop - estimatedTotalCop,
    overBudgetByCop: Math.max(0, estimatedTotalCop - (budgetCop ?? estimatedTotalCop)),
    checkedCount,
    totalCount: items.length,
    unpricedCount,
  };
}
export function calculateGroupTotalCop(g: ShoppingGroup, book: PriceBookEntry[]) {
  return g.items.reduce((sum, item) => {
    const p = findPrice({ ...item, store: item.store ?? g.store }, book);
    return sum + Math.round(item.quantity * ((p && getEffectivePrice(p).priceCop) ?? item.estimatedPriceCop ?? 0));
  }, 0);
}
export function updateBook(book: PriceBookEntry[], x: Line, price: number, source: 'store' | 'web') {
  const p = findPrice(x, book) ?? priceBookSchema.parse({ ...x, id: crypto.randomUUID() });
  const entry = recordPrice(p, price, source);
  return { entry, book: [entry, ...book.filter((a) => a.id !== entry.id)] };
}
export function finalizeShoppingTrip(
  list: ShoppingListState,
  book: PriceBookEntry[],
  groupName?: string,
  groups: ShoppingGroup[] = [],
) {
  const items = list.items
    .filter((i) => i.inCart)
    .map((x) => {
      if (x.confirmedPriceCop == null) return x;
      const result = updateBook(book, x, x.confirmedPriceCop, 'store');
      book = result.book;
      return {
        ...x,
        unit: purchaseUnit(x, result.entry),
        priceBookId: result.entry.id,
        estimatedPriceCop: x.confirmedPriceCop,
      };
    });
  const group = groupName
    ? {
        id: groups.find((g) => key(g.name) === key(groupName))?.id ?? crypto.randomUUID(),
        name: groupName,
        items: items.map(({ name, quantity, unit, aisle, store, ean, priceBookId, estimatedPriceCop, note }) => ({
          name,
          quantity,
          unit,
          aisle,
          store,
          ean,
          priceBookId,
          estimatedPriceCop,
          note,
        })),
      }
    : undefined;
  const trip = {
    date: new Date().toISOString(),
    items: items.map(({ nutrition, ...item }) => item),
    totalCop: computeShoppingSummary(items).inCartTotalCop,
  };
  return {
    book,
    group,
    list: {
      ...list,
      items: list.items.filter((i) => !i.inCart),
      history: [trip, ...(list.history ?? [])].slice(0, 24),
    },
  };
}
export function parseRecipeOrPromptToShoppingItems(text: string, scale = 1): Line[] {
  return text
    .split(/\n|;|,(?!\d)/)
    .map((x) => x.trim().replace(/^[-*•]\s*/, ''))
    .filter(Boolean)
    .map((line) => {
      const [, amount, unit, name] =
        line.match(/^(?:(\d+(?:[.,]\d+)?)\s*(?:(kg|g|ml|l|und|paq)\b\s*)?(?:de )?)?(.+)$/i) ?? [];
      return {
        name: name ?? line,
        quantity: Number(amount?.replace(',', '.') ?? 1) * scale,
        unit: (unit?.toLowerCase() ?? 'und') as Line['unit'],
        aisle: 'otros',
        lowSodiumSwap: /caldo|cubito|consomé/i.test(line)
          ? 'Hierbas y ajo'
          : /jamón|salchicha/i.test(line)
            ? 'Pollo fresco'
            : undefined,
      };
    });
}
