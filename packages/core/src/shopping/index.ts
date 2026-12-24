import {
  shoppingItemSchema,
  type ShoppingGroup,
  type ShoppingItem,
  type ShoppingListState,
  type PriceBookEntry,
} from '../schemas/shopping.ts';
import {
  findPrice,
  getEffectivePrice,
  purchaseUnit,
  same,
  shoppingKey as key,
  updateBook,
  type ShoppingLine as Line,
} from './shopping-price-book.ts';

export {
  classifySodium,
  findPrice,
  getEffectivePrice,
  purchaseUnit,
  recordPrice,
  same,
  updateBook,
  upsertPriceBookFromItem,
} from './shopping-price-book.ts';

export const activeId = 'shopping-active';

export function createGroupFromItems(
  items: ShoppingItem[],
  options: {
    id?: string;
    name: string;
    kind?: 'group' | 'recipe';
    servings?: number;
    prepMinutes?: number;
    notes?: string;
    steps?: ShoppingGroup['steps'];
    store?: ShoppingGroup['store'];
    existingGroups?: ShoppingGroup[];
  },
): ShoppingGroup {
  const existing =
    options.id
      ? options.existingGroups?.find((g) => g.id === options.id)
      : options.existingGroups?.find((g) => key(g.name) === key(options.name));
  const merged: Line[] = [];
  for (const x of items) {
    const line: Line = {
      name: x.name,
      quantity: x.quantity,
      unit: x.unit,
      aisle: x.aisle,
      store: x.store,
      ean: x.ean,
      plu: x.plu,
      brand: x.brand,
      packageSize: x.packageSize,
      imageUrl: x.imageUrl,
      imageThumbUrl: x.imageThumbUrl,
      priceBookId: x.priceBookId,
      estimatedPriceCop: x.confirmedPriceCop ?? x.estimatedPriceCop,
      listPriceCop: x.listPriceCop,
      note: x.note,
      lowSodiumSwap: x.lowSodiumSwap,
    };
    const match = merged.find((m) => same(m, line));
    if (match) match.quantity += line.quantity;
    else merged.push(line);
  }
  return {
    id: existing?.id ?? options.id ?? crypto.randomUUID(),
    name: options.name.trim(),
    kind: options.kind ?? (options.steps?.length ? 'recipe' : existing?.kind ?? 'group'),
    servings: options.servings ?? existing?.servings,
    prepMinutes: options.prepMinutes ?? existing?.prepMinutes,
    notes: options.notes ?? existing?.notes,
    steps: options.steps ?? existing?.steps,
    store: options.store ?? existing?.store,
    items: merged,
  };
}

export function mergeGroupsIntoShoppingList(
  current: ShoppingItem[],
  groups: ShoppingGroup[],
  book: PriceBookEntry[],
  options?: { scale?: number; excludeNames?: string[] },
) {
  const scale = options?.scale && options.scale > 0 ? options.scale : 1;
  const excluded = new Set((options?.excludeNames ?? []).map(key));
  const list = current.map((x) => ({ ...x, unit: purchaseUnit(x, findPrice(x, book)) }));
  for (const g of groups) {
    const isRealGroup = g.name && key(g.name) !== 'lista';
    for (const raw of g.items) {
      if (excluded.has(key(raw.name))) continue;
      const x = { ...raw, quantity: Number((raw.quantity * scale).toFixed(3)), store: raw.store ?? g.store ?? 'exito' };
      const p = findPrice(x, book);
      const price = p && getEffectivePrice(p);
      const effectivePriceCop = price?.priceCop ?? x.estimatedPriceCop;
      const effectiveSource =
        price && price.priceCop != null ? price.source : x.estimatedPriceCop != null ? ('web' as const) : ('none' as const);
      const item = shoppingItemSchema.parse({
        ...x,
        inCart: false,
        unit: purchaseUnit(x, p),
        id: crypto.randomUUID(),
        sourceGroupId: isRealGroup ? g.id : undefined,
        groupId: isRealGroup ? g.id : undefined,
        groupName: isRealGroup ? g.name : undefined,
        recipeTag: isRealGroup ? g.name : undefined,
        priceBookId: p?.id ?? x.priceBookId,
        nutrition: p?.nutrition,
        ean: p?.ean ?? x.ean,
        plu: p?.plu ?? x.plu,
        brand: p?.brand ?? x.brand,
        packageSize: p?.packageSize ?? x.packageSize,
        imageUrl: p?.imageUrl ?? x.imageUrl,
        imageThumbUrl: p?.imageThumbUrl ?? x.imageThumbUrl,
        listPriceCop: p?.listPriceCop ?? x.listPriceCop,
        estimatedPriceCop: effectivePriceCop,
        confirmedPriceCop: effectiveSource === 'store' ? effectivePriceCop : undefined,
        priceSource: effectiveSource,
      });
      const match = list.find((i) => same(i, item));
      if (match) {
        match.quantity += item.quantity;
        match.inCart = false;
        if (isRealGroup && !match.groupId) {
          match.groupId = g.id;
          match.groupName = g.name;
          match.sourceGroupId = g.id;
          match.recipeTag = g.name;
        }
      } else list.push(item);
    }
  }
  return list;
}

export function computeShoppingSummary(items: ShoppingItem[], budgetCop?: number) {
  let estimatedTotalCop = 0;
  let inCartTotalCop = 0;
  let unpricedCount = 0;
  let checkedCount = 0;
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
          name, quantity, unit, aisle, store, ean, priceBookId, estimatedPriceCop, note,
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
