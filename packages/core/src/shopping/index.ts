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
import { inferShoppingAisle } from './aisle.ts';
import { toBaseGramsOrMl } from './cook-intelligence.ts';

export { inferShoppingAisle } from './aisle.ts';
export {
  classifySodium, findPrice, getEffectivePrice, purchaseUnit, recordPrice, same, updateBook, upsertPriceBookFromItem,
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
      name: x.name, quantity: x.quantity, unit: x.unit, aisle: x.aisle, store: x.store,
      ean: x.ean, plu: x.plu, brand: x.brand, packageSize: x.packageSize,
      imageUrl: x.imageUrl, imageThumbUrl: x.imageThumbUrl, priceBookId: x.priceBookId,
      estimatedPriceCop: x.confirmedPriceCop ?? x.estimatedPriceCop,
      listPriceCop: x.listPriceCop, note: x.note, lowSodiumSwap: x.lowSodiumSwap,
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
  options?: { scale?: number; excludeNames?: string[]; excludePantryStaples?: boolean },
) {
  const scale = options?.scale && options.scale > 0 ? options.scale : 1;
  const excluded = new Set((options?.excludeNames ?? []).map(key));
  const list = current.map((x) => ({ ...x, unit: purchaseUnit(x, findPrice(x, book)) }));
  for (const g of groups) {
    const isRealGroup = g.name && key(g.name) !== 'lista';
    for (const raw of g.items) {
      if (excluded.has(key(raw.name))) continue;
      if (options?.excludePantryStaples && raw.pantryStaple) continue;
      const p = findPrice({ ...raw, store: raw.store ?? g.store ?? 'exito' }, book);
      const packSize = p?.packageSize ?? raw.packageSize;
      const packUnit = p?.unit ?? raw.unit;
      let computedQty = Number((raw.quantity * scale).toFixed(3));
      // When recipeQuantity is separated from purchase pack size, buy minimum whole packages needed
      if (raw.recipeQuantity != null && packSize && packSize > 0 && raw.quantity <= 1) {
        const recBase = toBaseGramsOrMl(raw.recipeQuantity * scale, raw.recipeUnit ?? raw.unit);
        const packBase = toBaseGramsOrMl(packSize, packUnit);
        if (recBase && packBase && recBase.kind === packBase.kind) {
          computedQty = Math.max(1, Math.ceil(recBase.amount / packBase.amount));
        }
      }
      const x = { ...raw, quantity: computedQty, store: raw.store ?? g.store ?? 'exito' };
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

export function isPackageWeightUnit(unit: ShoppingItem['unit']): boolean {
  return unit === 'g' || unit === 'ml';
}

/**
 * Computes the COP subtotal for a single shopping list line.
 *
 * Weight/volume lines in `g` or `ml` (e.g., "500 g de lentejas" at $3.500) store the price
 * for the line's stated package/weight rather than per single gram or milliliter.
 */
export function computeShoppingItemTotalCop(item: Pick<ShoppingItem, 'quantity' | 'unit' | 'packageSize' | 'confirmedPriceCop' | 'estimatedPriceCop'>): number {
  const price = item.confirmedPriceCop ?? item.estimatedPriceCop;
  if (price == null) return 0;
  if (isPackageWeightUnit(item.unit)) {
    const packSize = item.packageSize;
    if (packSize && packSize > 0 && item.quantity > packSize) {
      return Math.round(Math.ceil(item.quantity / packSize) * price);
    }
    return Math.round(price);
  }
  return Math.round(price * item.quantity);
}

export function computeShoppingSummary(items: ShoppingItem[], budgetCop?: number) {
  let estimatedTotalCop = 0;
  let inCartTotalCop = 0;
  let unpricedCount = 0;
  let checkedCount = 0;
  for (const x of items) {
    const price = x.confirmedPriceCop ?? x.estimatedPriceCop;
    if (price == null) unpricedCount++;
    const amount = computeShoppingItemTotalCop(x);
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

export function resolveGroupItemPriceCop(
  item: Line,
  groupStore: ShoppingGroup['store'] | undefined,
  book: PriceBookEntry[],
  fallbackListItems?: readonly ShoppingItem[],
): { unitPriceCop?: number; totalCop: number; source: 'store' | 'web' | 'none' } {
  const itemKey = key(item.name);
  const store = item.store ?? groupStore;

  let bookMatch = findPrice({ ...item, store }, book);
  if (!bookMatch || getEffectivePrice(bookMatch).priceCop == null) {
    const relaxed =
      (item.ean ? book.find((p) => p.ean === item.ean && getEffectivePrice(p).priceCop != null) : undefined) ??
      (item.plu ? book.find((p) => p.plu === item.plu && getEffectivePrice(p).priceCop != null) : undefined) ??
      book.find(
        (p) =>
          key(p.name) === itemKey &&
          (!store || p.store === store) &&
          getEffectivePrice(p).priceCop != null,
      ) ??
      book.find((p) => key(p.name) === itemKey && getEffectivePrice(p).priceCop != null);
    if (relaxed) bookMatch = relaxed;
  }

  const bookEff = bookMatch ? getEffectivePrice(bookMatch) : undefined;
  let unitPriceCop = bookEff?.priceCop ?? item.estimatedPriceCop;
  let source: 'store' | 'web' | 'none' =
    bookEff?.priceCop != null ? bookEff.source : unitPriceCop != null ? 'web' : 'none';

  if (unitPriceCop == null && fallbackListItems?.length) {
    const listMatch = fallbackListItems.find(
      (li) =>
        (li.confirmedPriceCop != null || li.estimatedPriceCop != null) &&
        ((item.priceBookId && li.priceBookId === item.priceBookId) ||
          (item.ean && li.ean === item.ean) ||
          (item.plu && li.plu === item.plu) ||
          key(li.name) === itemKey),
    );
    if (listMatch) {
      unitPriceCop = listMatch.confirmedPriceCop ?? listMatch.estimatedPriceCop;
      source = listMatch.confirmedPriceCop != null ? 'store' : 'web';
    }
  }

  if (unitPriceCop == null) {
    return { unitPriceCop: undefined, totalCop: 0, source: 'none' };
  }

  const packSize = bookMatch?.packageSize ?? item.packageSize;
  const packUnit = bookMatch?.unit;
  const effectiveQty =
    packSize && packUnit && item.unit === packUnit && item.unit !== 'paq' && item.quantity > 0
      ? Math.max(1, Math.ceil(item.quantity / packSize))
      : item.quantity;

  return {
    unitPriceCop,
    totalCop: Math.round(effectiveQty * unitPriceCop),
    source,
  };
}

export function calculateGroupTotalCop(
  g: ShoppingGroup,
  book: PriceBookEntry[],
  fallbackListItems?: readonly ShoppingItem[],
) {
  return g.items.reduce(
    (sum, item) => sum + resolveGroupItemPriceCop(item, g.store, book, fallbackListItems).totalCop,
    0,
  );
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
      const convertingWeightToPack = isPackageWeightUnit(x.unit) && x.quantity > 0;
      const normalizedItem =
        convertingWeightToPack && x.packageSize == null
          ? { ...x, packageSize: x.quantity }
          : x;
      const result = updateBook(book, normalizedItem, x.confirmedPriceCop, 'store');
      book = result.book;
      const linkedUnit = purchaseUnit({ ...normalizedItem, priceBookId: result.entry.id }, result.entry);
      const linkedPackSize = result.entry.packageSize ?? normalizedItem.packageSize;
      const nextQuantity =
        convertingWeightToPack && linkedUnit === 'paq' && linkedPackSize
          ? Math.max(1, Math.ceil(normalizedItem.quantity / linkedPackSize))
          : normalizedItem.quantity;
      return {
        ...normalizedItem,
        quantity: nextQuantity,
        unit: linkedUnit,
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

const PROTECTED_CONJUNCTIONS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bsal\s+y\s+pimienta\b/gi, 'sal __AND__ pimienta'],
  [/\bmiel\s+y\s+mostaza\b/gi, 'miel __AND__ mostaza'],
  [/\baceite\s+y\s+vinagre\b/gi, 'aceite __AND__ vinagre'],
];

const UNIT_ALIASES: Record<string, { unit: Line['unit']; multiplier?: number }> = {
  g: { unit: 'g' },
  gr: { unit: 'g' },
  grs: { unit: 'g' },
  gramo: { unit: 'g' },
  gramos: { unit: 'g' },
  kg: { unit: 'kg' },
  kilo: { unit: 'kg' },
  kilos: { unit: 'kg' },
  lb: { unit: 'g', multiplier: 500 },
  lbs: { unit: 'g', multiplier: 500 },
  libra: { unit: 'g', multiplier: 500 },
  libras: { unit: 'g', multiplier: 500 },
  ml: { unit: 'ml' },
  cc: { unit: 'ml' },
  l: { unit: 'l' },
  lt: { unit: 'l' },
  litro: { unit: 'l' },
  litros: { unit: 'l' },
  und: { unit: 'und' },
  u: { unit: 'und' },
  unidad: { unit: 'und' },
  unidades: { unit: 'und' },
  paq: { unit: 'paq' },
  paquete: { unit: 'paq' },
  paquetes: { unit: 'paq' },
  bolsa: { unit: 'paq' },
  bolsas: { unit: 'paq' },
  caja: { unit: 'paq' },
  cajas: { unit: 'paq' },
  lata: { unit: 'paq' },
  latas: { unit: 'paq' },
  botella: { unit: 'paq' },
  botellas: { unit: 'paq' },
};

const UNIT_PATTERN = Object.keys(UNIT_ALIASES).sort((a, b) => b.length - a.length).join('|');
const LINE_PARSE_RE = new RegExp(
  `^(?:(\\d+(?:[.,]\\d+)?)\\s*(?:(${UNIT_PATTERN})\\b\\.?\\s*)?(?:de\\s+)?)?(.+)$`,
  'i',
);

function splitNaturalShoppingLines(text: string): string[] {
  let masked = text;
  for (const [pattern, replacement] of PROTECTED_CONJUNCTIONS) {
    masked = masked.replace(pattern, replacement);
  }
  return masked
    .split(/\n|;|,(?!\d)|\s+(?:y|e)\s+/i)
    .map((chunk) =>
      chunk
        .replace(/__AND__/g, 'y')
        .trim()
        .replace(/^(?:[-*•]+|\d+[.)]|\[[ xX]?\])\s*/, '')
        .trim(),
    )
    .filter(Boolean);
}

export function parseRecipeOrPromptToShoppingItems(text: string, scale = 1): Line[] {
  return splitNaturalShoppingLines(text).map((line) => {
    const [, rawAmount, rawUnit, rawName] = line.match(LINE_PARSE_RE) ?? [];
    const name = (rawName ?? line).trim();
    const mapped = rawUnit ? UNIT_ALIASES[rawUnit.toLowerCase()] : undefined;
    const baseQty = Number(rawAmount?.replace(',', '.') ?? 1);
    const quantity = Number((baseQty * (mapped?.multiplier ?? 1) * scale).toFixed(3));
    const unit: Line['unit'] = mapped?.unit ?? 'und';
    return {
      name,
      quantity,
      unit,
      aisle: inferShoppingAisle(name),
      lowSodiumSwap: /caldo|cubito|consomé/i.test(line)
        ? 'Hierbas y ajo'
        : /jamón|salchicha/i.test(line)
          ? 'Pollo fresco'
          : undefined,
    };
  });
}
