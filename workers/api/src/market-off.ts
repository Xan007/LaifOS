import type { OffProduct, OffSearchResponse } from '../../../packages/core/src/shopping/off.ts';
import { normalizeOffProduct } from './market-off-normalize.ts';

export const OFF_USER_AGENT = 'LaifOS/1.0 (https://laifos.app)';
const SEARCH_TTL_MS = 24 * 60 * 60 * 1000;
const PRODUCT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 4500;
const DISCOVER_FIELDS = 'code,product_name,brands';
const PRODUCT_FIELDS =
  'code,product_name,product_name_es,brands,quantity,product_quantity,product_quantity_unit,nutriments,nova_group,nutriscore_grade,image_front_small_url,image_front_url,ingredients_text_es,countries_tags';
const BATCH_FIELDS =
  'code,product_name,product_name_es,brands,quantity,product_quantity,product_quantity_unit,nutriments,nova_group,nutriscore_grade,image_front_small_url,image_front_url,countries_tags';

const ACCENT_MAP: Record<string, string[]> = {
  exito: ['exito', 'éxito'],
  alqueria: ['alqueria', 'alquería'],
  atun: ['atun', 'atún'],
  jamon: ['jamon', 'jamón'],
  azucar: ['azucar', 'azúcar'],
  cafe: ['cafe', 'café'],
  maiz: ['maiz', 'maíz'],
  limon: ['limon', 'limón'],
  platano: ['platano', 'plátano'],
  pina: ['pina', 'piña'],
  yogur: ['yogur', 'yogurt'],
};

function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '');
}

function sanitizeLucene(input: string): string {
  return input
    .replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function expandToken(raw: string): string {
  const plain = stripAccents(raw).toLowerCase();
  const variants = ACCENT_MAP[plain];
  if (variants) return `(${variants.join(' OR ')})`;
  return raw;
}

function fuzzyToken(raw: string): string {
  const plain = stripAccents(raw).toLowerCase();
  const variants = ACCENT_MAP[plain];
  if (variants) {
    return `(${variants.map((v) => (v.length >= 4 ? `${v}~1` : v)).join(' OR ')})`;
  }
  return raw.length >= 4 ? `${raw}~1` : raw;
}

async function readCache<T>(db: D1Database, key: string): Promise<{ value: T; fresh: boolean } | null> {
  try {
    const row = await db
      .prepare('SELECT body, expires_at FROM off_cache WHERE key=?')
      .bind(key)
      .first<{ body: string; expires_at: number }>();
    if (!row) return null;
    return { value: JSON.parse(row.body) as T, fresh: row.expires_at > Date.now() };
  } catch {
    return null;
  }
}

async function writeCache(db: D1Database, key: string, value: unknown, ttlMs: number): Promise<void> {
  try {
    await db
      .prepare('INSERT OR REPLACE INTO off_cache (key, body, expires_at) VALUES (?,?,?)')
      .bind(key, JSON.stringify(value), Date.now() + ttlMs)
      .run();
  } catch {
    // Best-effort cache write
  }
}

class UpstreamError extends Error {
  status: number | 'timeout';
  constructor(status: number | 'timeout') {
    super(`OFF_${status}`);
    this.status = status;
  }
}

async function fetchJson(url: string): Promise<unknown> {
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': OFF_USER_AGENT, Accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new UpstreamError(res.status);
    return await res.json();
  } catch (err) {
    if (err instanceof UpstreamError) throw err;
    if (err instanceof DOMException && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
      throw new UpstreamError('timeout');
    }
    throw new UpstreamError(502);
  }
}

function extractRawList(payload: unknown): unknown[] {
  if (!payload || typeof payload !== 'object') return [];
  const p = payload as Record<string, unknown>;
  if (Array.isArray(p.hits)) return p.hits;
  if (Array.isArray(p.products)) return p.products;
  return [];
}

function scoreProduct(p: OffProduct, plainTokens: string[]): number {
  const hay = stripAccents(`${p.name} ${p.brand ?? ''}`).toLowerCase();
  let score = 0;
  if (p.countryMatch) score += 100;
  for (const t of plainTokens) {
    if (t.length >= 2 && hay.includes(t)) score += 20;
  }
  if (p.imageThumbUrl || p.imageUrl) score += 10;
  if (p.nutrition) score += 5;
  return score;
}

export async function searchOffProducts(
  db: D1Database,
  query: string,
  country = 'colombia',
  limit = 8,
): Promise<OffSearchResponse> {
  const q = query.trim();
  const safeLimit = Math.min(12, Math.max(1, limit));
  const safeCountry = country.trim().toLowerCase() || 'colombia';
  const clean = sanitizeLucene(q);
  const tokens = clean.split(/\s+/).filter((t) => t.length >= 2);
  const plainTokens = tokens.map((t) => stripAccents(t).toLowerCase());
  const cacheKey = `off_search_v2:${safeCountry}:${plainTokens.join(' ') || q.toLowerCase()}`;

  const cached = await readCache<OffProduct[]>(db, cacheKey);
  if (cached?.fresh && cached.value.length > 0) {
    const slice = cached.value.slice(0, safeLimit);
    return {
      results: slice,
      items: slice,
      degraded: false,
      source: 'cache',
      meta: { query: q, strategyUsed: 'cache', cached: true },
    };
  }

  // Step 1: Discover EANs via Search-a-licious (fields=code,product_name,brands ONLY to avoid HTTP 500 KeyError: 'lc').
  // Note: live Search-a-licious rejects `countries_tags` with HTTP 400; `countries:"en:colombia"` is the indexed field.
  const expanded = tokens.map(expandToken).join(' ');
  const fuzzyAll = tokens.map(fuzzyToken).join(' ');
  const fuzzyOr = tokens.length > 1 ? `(${tokens.map(fuzzyToken).join(' OR ')})` : fuzzyAll;

  const strategies: Array<{ name: string; qStr: string }> = [
    { name: 'colombia_accent', qStr: `${expanded} countries:"en:${safeCountry}"` },
    { name: 'colombia_fuzzy', qStr: `${fuzzyAll} countries:"en:${safeCountry}"` },
    ...(tokens.length > 1
      ? [{ name: 'colombia_or_fuzzy', qStr: `${fuzzyOr} countries:"en:${safeCountry}"` }]
      : []),
    { name: 'broad_es_fuzzy', qStr: fuzzyOr },
  ];

  const discoveredCodes: string[] = [];
  const discoveredRaw: Array<Record<string, unknown>> = [];
  const seenCodes = new Set<string>();
  let anySuccess = false;
  let lastError: number | 'timeout' | undefined;
  let strategyUsed = 'none';

  for (const s of strategies) {
    if (discoveredCodes.length >= 6) break;
    const url =
      'https://search.openfoodfacts.org/search?q=' +
      encodeURIComponent(s.qStr) +
      `&page_size=12&langs=es&fields=${DISCOVER_FIELDS}`;
    try {
      const data = await fetchJson(url);
      anySuccess = true;
      const rawList = extractRawList(data);
      let added = 0;
      for (const raw of rawList) {
        if (!raw || typeof raw !== 'object') continue;
        const r = raw as Record<string, unknown>;
        const code = typeof r.code === 'string' ? r.code.trim() : '';
        if (!/^\d{8,14}$/.test(code) || seenCodes.has(code)) continue;
        seenCodes.add(code);
        discoveredCodes.push(code);
        discoveredRaw.push(r);
        added++;
        if (discoveredCodes.length >= 12) break;
      }
      if (added > 0 && strategyUsed === 'none') strategyUsed = s.name;
    } catch (err) {
      if (err instanceof UpstreamError) lastError = err.status;
    }
  }

  if (discoveredCodes.length === 0) {
    const emptyRes: OffSearchResponse = {
      results: [],
      items: [],
      degraded: !anySuccess,
      upstreamStatus: lastError,
      source: 'search-a-licious',
      reason: anySuccess ? undefined : 'Open Food Facts no respondió a tiempo',
      meta: { query: q, strategyUsed, cached: false, upstreamStatus: lastError },
    };
    return emptyRes;
  }

  // Step 2: Single HTTP batch hydration via Product Opener API v2 (with 1 retry on transient 503/timeout).
  let hydrated: OffProduct[] = [];
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const batchUrl =
        `https://world.openfoodfacts.org/api/v2/search?code=${encodeURIComponent(discoveredCodes.slice(0, 12).join(','))}` +
        `&page_size=12&fields=${BATCH_FIELDS}`;
      const data = await fetchJson(batchUrl);
      hydrated = extractRawList(data)
        .map((raw) => normalizeOffProduct(raw, safeCountry))
        .filter((p): p is OffProduct => p !== null);
      break;
    } catch (err) {
      if (err instanceof UpstreamError) lastError = err.status;
    }
  }
  if (hydrated.length === 0) {
    // Graceful fallback: keep Step 1 hits (code/name/brand) instead of discarding them on transient v2 503.
    const fallbackItems = discoveredRaw
      .map((raw) => normalizeOffProduct(raw, safeCountry))
      .filter((p): p is OffProduct => p !== null);
    if (fallbackItems.length > 0) {
      fallbackItems.sort((a, b) => scoreProduct(b, plainTokens) - scoreProduct(a, plainTokens));
      const slice = fallbackItems.slice(0, safeLimit);
      return {
        results: slice,
        items: slice,
        degraded: false,
        upstreamStatus: lastError,
        source: 'search-a-licious',
        meta: { query: q, strategyUsed: `${strategyUsed}_step1_fallback`, cached: false, upstreamStatus: lastError },
      };
    }
    return {
      results: [],
      items: [],
      degraded: true,
      upstreamStatus: lastError,
      source: 'search-a-licious',
      reason: 'Open Food Facts no pudo completar los detalles ahora',
      meta: { query: q, strategyUsed, cached: false, upstreamStatus: lastError },
    };
  }

  hydrated.sort((a, b) => scoreProduct(b, plainTokens) - scoreProduct(a, plainTokens));
  const trimmed = hydrated.slice(0, safeLimit);

  // Cache ONLY non-empty successful responses.
  if (trimmed.length > 0) {
    await writeCache(db, cacheKey, trimmed, SEARCH_TTL_MS);
  }

  return {
    results: trimmed,
    items: trimmed,
    degraded: false,
    source: 'search-a-licious',
    meta: { query: q, strategyUsed, cached: false, upstreamStatus: lastError },
  };
}

export async function getOffProduct(
  db: D1Database,
  ean: string,
  country = 'colombia',
): Promise<{ product: OffProduct | null; degraded: boolean; upstreamStatus?: number | 'timeout' }> {
  const code = ean.trim();
  const cacheKey = `p:${code}`;
  const cached = await readCache<OffProduct>(db, cacheKey);
  if (cached?.fresh) return { product: cached.value, degraded: false };

  const urls = [
    `https://world.openfoodfacts.org/api/v3/product/${code}?fields=${PRODUCT_FIELDS}`,
    `https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${PRODUCT_FIELDS}`,
  ];
  let lastError: number | 'timeout' | undefined;
  let anyOk = false;

  for (const url of urls) {
    try {
      const data = (await fetchJson(url)) as { product?: unknown };
      anyOk = true;
      if (!data?.product) continue;
      const normalized = normalizeOffProduct(data.product, country);
      if (normalized) {
        await writeCache(db, cacheKey, normalized, PRODUCT_TTL_MS);
        return { product: normalized, degraded: false };
      }
    } catch (err) {
      if (err instanceof UpstreamError) lastError = err.status;
    }
  }

  if (cached) return { product: cached.value, degraded: true, upstreamStatus: lastError };
  return { product: null, degraded: !anyOk, upstreamStatus: lastError };
}

export async function getOffProductsBatch(
  db: D1Database,
  codes: string[],
  country = 'colombia',
): Promise<OffSearchResponse> {
  const validCodes = Array.from(new Set(codes.map((c) => c.trim()).filter((c) => /^\d{8,14}$/.test(c)))).slice(0, 15);
  if (!validCodes.length) return { results: [], items: [], degraded: false, source: 'cache' };

  const hits: OffProduct[] = [];
  const misses: string[] = [];

  for (const code of validCodes) {
    const cached = await readCache<OffProduct>(db, `p:${code}`);
    if (cached?.fresh) hits.push(cached.value);
    else misses.push(code);
  }

  if (!misses.length) return { results: hits, items: hits, degraded: false, source: 'cache' };

  try {
    const url =
      `https://world.openfoodfacts.org/api/v2/search?code=${encodeURIComponent(misses.join(','))}` +
      `&page_size=${misses.length}&fields=${BATCH_FIELDS}`;
    const data = await fetchJson(url);
    const fetched = extractRawList(data)
      .map((raw) => normalizeOffProduct(raw, country))
      .filter((p): p is OffProduct => p !== null);
    for (const product of fetched) {
      await writeCache(db, `p:${product.code}`, product, PRODUCT_TTL_MS);
    }
    const merged = [...hits, ...fetched];
    return { results: merged, items: merged, degraded: false, source: 'legacy' };
  } catch (err) {
    const status = err instanceof UpstreamError ? err.status : undefined;
    return {
      results: hits,
      items: hits,
      degraded: true,
      upstreamStatus: status,
      reason: 'Open Food Facts no respondió a tiempo',
    };
  }
}
