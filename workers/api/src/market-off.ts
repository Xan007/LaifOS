import type { OffProduct, OffSearchResponse } from '../../../packages/core/src/shopping/off.ts';
import { normalizeOffProduct } from './market-off-normalize.ts';
import {
  BATCH_FIELDS,
  DISCOVER_FIELDS,
  expandToken,
  extractRawList,
  fetchOffJson as fetchJson,
  fuzzyToken,
  PRODUCT_FIELDS,
  PRODUCT_TTL_MS,
  readOffCache as readCache,
  sanitizeLucene,
  scoreOffProduct as scoreProduct,
  SEARCH_TTL_MS,
  stripAccents,
  UpstreamError,
  writeOffCache as writeCache,
} from './market-off-helpers.ts';

export { OFF_USER_AGENT } from './market-off-helpers.ts';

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
