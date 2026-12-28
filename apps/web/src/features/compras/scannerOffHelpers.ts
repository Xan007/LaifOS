import {
  classifySodium,
  nutritionSchema,
  priceBookSchema,
  type OffProduct,
  type PriceBookEntry,
} from '@laifos/core';

export type RawScannerHit = Partial<OffProduct> & {
  ean?: string;
  nutrition?: PriceBookEntry['nutrition'] | OffProduct['nutrition'];
};

export const EAN_RE = /^(?:\d{8}|\d{12,14})$/;
export const safeHttpsUrl = (raw?: string) => (raw && /^https:\/\/\S+$/i.test(raw.trim()) ? raw.trim() : undefined);

export function normalizeHitNutrition(hit: RawScannerHit): PriceBookEntry['nutrition'] | undefined {
  if (!hit.nutrition) return undefined;
  const already = nutritionSchema.safeParse(hit.nutrition);
  if (already.success) return already.data;
  const off = hit.nutrition as OffProduct['nutrition'];
  if (!off) return undefined;
  const sodium =
    typeof off.sodiumMg === 'number' && Number.isFinite(off.sodiumMg) && off.sodiumMg >= 0
      ? off.sodiumMg
      : undefined;
  const parsed = nutritionSchema.safeParse({
    sodiumMgPer100g: sodium,
    sugarsGPer100g: typeof off.sugarG === 'number' && off.sugarG >= 0 ? off.sugarG : undefined,
    saturatedFatGPer100g:
      typeof off.saturatedFatG === 'number' && off.saturatedFatG >= 0 ? off.saturatedFatG : undefined,
    novaGroup: hit.novaGroup,
    nutriScore: hit.nutriscore,
    ingredients: hit.ingredients?.slice(0, 5000),
    healthVerdict: classifySodium(sodium),
    source: 'openfoodfacts',
    updatedAt: new Date().toISOString(),
  });
  return parsed.success ? parsed.data : undefined;
}

export function hitSodiumMg(hit: RawScannerHit): number | undefined {
  const n = hit.nutrition as Record<string, unknown> | undefined;
  const v = n?.sodiumMgPer100g ?? n?.sodiumMg;
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
}

export function hitVerdict(hit: RawScannerHit): 'good' | 'watch' | 'avoid' | 'unknown' {
  const n = hit.nutrition as Record<string, unknown> | undefined;
  if (n?.healthVerdict === 'good' || n?.healthVerdict === 'watch' || n?.healthVerdict === 'avoid') {
    return n.healthVerdict;
  }
  return classifySodium(hitSodiumMg(hit));
}

export function scannerHitToPriceBook(
  hit: RawScannerHit,
  options: {
    fallbackName: string;
    fallbackCode?: string;
    preferredStore: PriceBookEntry['store'];
    book: PriceBookEntry[];
  },
): PriceBookEntry | null {
  const rawCode = (hit.ean ?? hit.code ?? options.fallbackCode ?? '').trim();
  const code = EAN_RE.test(rawCode) ? rawCode : undefined;
  const prev = code
    ? options.book.find((x) => x.ean === code && x.store === options.preferredStore)
    : undefined;
  const resolvedName = (hit.name?.trim() || options.fallbackName.trim() || code || 'Producto').slice(0, 160);
  const resolvedBrand = (hit.brand?.trim() || prev?.brand || '').slice(0, 160) || undefined;
  const imageUrl = safeHttpsUrl(hit.imageUrl) ?? prev?.imageUrl;
  const imageThumbUrl = safeHttpsUrl(hit.imageThumbUrl) ?? prev?.imageThumbUrl ?? imageUrl;
  const parsed = priceBookSchema.safeParse({
    id: prev?.id ?? crypto.randomUUID(),
    ...prev,
    name: resolvedName,
    brand: resolvedBrand,
    imageUrl,
    imageThumbUrl,
    store: prev?.store ?? options.preferredStore,
    unit: hit.unit ?? prev?.unit ?? 'und',
    packageSize: hit.packageSize ?? prev?.packageSize,
    ean: code ?? prev?.ean,
    nutrition: normalizeHitNutrition(hit) ?? prev?.nutrition,
  });
  return parsed.success ? parsed.data : null;
}
