import {
  parseQuantityLabel,
  sodiumVerdict,
  type OffNutrition,
  type OffProduct,
} from './off.ts';

const EAN_RE = /^\d{8,14}$/;
const LOCALE_PREFIX_RE = /^[a-z]{2}:/i;

function isSafeHttpsUrl(value: unknown): value is string {
  return typeof value === 'string' && value.startsWith('https://');
}

function stripLocalePrefix(raw: string): string {
  return raw.replace(LOCALE_PREFIX_RE, '').trim();
}

function extractBrand(brands: unknown): string | undefined {
  if (Array.isArray(brands)) {
    const first = brands.find((b) => typeof b === 'string' && b.trim());
    return first ? stripLocalePrefix(first) : undefined;
  }
  if (typeof brands === 'string' && brands.trim()) {
    return stripLocalePrefix(brands.split(',')[0] ?? '');
  }
  return undefined;
}

function extractBarcodePath(code: string): string {
  if (code.length <= 8) return code;
  return `${code.slice(0, 3)}/${code.slice(3, 6)}/${code.slice(6, 9)}/${code.slice(9)}`;
}

function pickUrlFromLangMap(map: unknown): string | undefined {
  if (!map || typeof map !== 'object') return undefined;
  const m = map as Record<string, unknown>;
  const candidate = m.es ?? m.en ?? Object.values(m)[0];
  return isSafeHttpsUrl(candidate) ? candidate : undefined;
}

function buildImageFromSelected(code: string, selectedImages: unknown, images: unknown): string | undefined {
  if (selectedImages && typeof selectedImages === 'object') {
    const front = (selectedImages as Record<string, unknown>).front;
    if (front && typeof front === 'object') {
      const f = front as Record<string, unknown>;
      const fromSmall = pickUrlFromLangMap(f.small);
      if (fromSmall) return fromSmall;
      const fromDisplay = pickUrlFromLangMap(f.display);
      if (fromDisplay) return fromDisplay;
    }
  }
  if (!images || typeof images !== 'object') return undefined;
  const selected = (images as Record<string, unknown>).selected;
  if (!selected || typeof selected !== 'object') return undefined;
  const front = (selected as Record<string, unknown>).front;
  if (!front || typeof front !== 'object') return undefined;
  const f = front as Record<string, unknown>;
  const entry = (f.es ?? f.en ?? Object.values(f)[0]) as Record<string, unknown> | undefined;
  const rev = entry?.rev;
  if (typeof rev !== 'number' && typeof rev !== 'string') return undefined;
  const lang = f.es ? 'es' : f.en ? 'en' : Object.keys(f)[0] ?? 'es';
  return `https://images.openfoodfacts.org/images/products/${extractBarcodePath(code)}/front_${lang}.${rev}.200.jpg`;
}

function extractImages(raw: Record<string, unknown>, code: string): { imageThumbUrl?: string; imageUrl?: string } {
  const thumbCandidates = [
    raw.image_front_small_url,
    raw.image_small_url,
    raw.image_front_url,
    raw.image_url,
  ];
  const fullCandidates = [raw.image_front_url, raw.image_url, raw.image_front_small_url];
  const imageThumbUrl =
    thumbCandidates.find(isSafeHttpsUrl) ?? buildImageFromSelected(code, raw.selected_images, raw.images);
  const imageUrl = fullCandidates.find(isSafeHttpsUrl) ?? imageThumbUrl;
  return { imageThumbUrl, imageUrl };
}

function asNumber(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : undefined;
}

function extractNutrition(raw: Record<string, unknown>): OffNutrition | undefined {
  const nutriments = raw.nutriments;
  if (!nutriments || typeof nutriments !== 'object') return undefined;
  const n = nutriments as Record<string, unknown>;

  const sodiumG = asNumber(n.sodium_100g);
  const saltG = asNumber(n.salt_100g);
  const sodiumMg =
    sodiumG != null ? Math.round(sodiumG * 1000) : saltG != null ? Math.round(saltG * 400) : undefined;
  const proteinG = asNumber(n.proteins_100g);
  const sugarG = asNumber(n.sugars_100g);
  const saturatedFatG = asNumber(n['saturated-fat_100g']);
  const kcal = asNumber(n['energy-kcal_100g']);

  if (sodiumMg == null && proteinG == null && sugarG == null && saturatedFatG == null && kcal == null) {
    return undefined;
  }
  return { sodiumMg, proteinG, sugarG, saturatedFatG, kcal };
}

export function normalizeOffProduct(raw: unknown, targetCountry = 'colombia'): OffProduct | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const code = typeof r.code === 'string' ? r.code.trim() : '';
  if (!EAN_RE.test(code)) return null;

  const rawName =
    (typeof r.product_name_es === 'string' && r.product_name_es.trim()) ||
    (typeof r.product_name === 'string' && r.product_name.trim()) ||
    '';
  if (!rawName) return null;

  const quantityLabel = typeof r.quantity === 'string' && r.quantity.trim() ? r.quantity.trim() : undefined;
  const parsedQty = parseQuantityLabel(quantityLabel);
  const { imageThumbUrl, imageUrl } = extractImages(r, code);

  const countries = Array.isArray(r.countries)
    ? r.countries
    : Array.isArray(r.countries_tags)
      ? r.countries_tags
      : [];
  const countryNeedle = targetCountry.trim().toLowerCase();
  const countryMatch = countries.some(
    (c) => typeof c === 'string' && c.toLowerCase().includes(countryNeedle),
  );

  const nova = r.nova_group;
  const novaGroup = nova === 1 || nova === 2 || nova === 3 || nova === 4 ? nova : undefined;
  const nutriscore =
    typeof r.nutriscore_grade === 'string' && /^[a-e]$/i.test(r.nutriscore_grade)
      ? r.nutriscore_grade.toLowerCase()
      : undefined;

  const nutrition = extractNutrition(r);
  const ingredientsRaw =
    (typeof r.ingredients_text_es === 'string' && r.ingredients_text_es.trim()) ||
    (typeof r.ingredients_text === 'string' && r.ingredients_text.trim()) ||
    undefined;

  return {
    code,
    name: rawName,
    brand: extractBrand(r.brands),
    quantityLabel,
    packageSize: parsedQty?.packageSize,
    unit: parsedQty?.unit,
    imageThumbUrl,
    imageUrl,
    novaGroup,
    nutriscore,
    countryMatch,
    ...(nutrition ? { nutrition, sodiumVerdict: sodiumVerdict(nutrition.sodiumMg) } : {}),
    ...(ingredientsRaw ? { ingredients: ingredientsRaw.slice(0, 2000) } : {}),
  };
}
