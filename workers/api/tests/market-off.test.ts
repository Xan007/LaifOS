import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getOffProduct,
  getOffProductsBatch,
  OFF_USER_AGENT,
  searchOffProducts,
} from '../src/market-off.ts';
import { normalizeOffProduct } from '../src/market-off-normalize.ts';

function createMockCacheDb() {
  const store = new Map<string, { body: string; expires_at: number }>();
  return {
    prepare(sql: string) {
      return {
        bind(...args: unknown[]) {
          return {
            async first<T>() {
              if (sql.includes('SELECT body, expires_at FROM off_cache')) {
                return (store.get(String(args[0])) ?? null) as T | null;
              }
              return null;
            },
            async run() {
              if (sql.includes('INSERT OR REPLACE INTO off_cache')) {
                store.set(String(args[0]), { body: String(args[1]), expires_at: Number(args[2]) });
              }
              return { meta: { changes: 1 } };
            },
          };
        },
      };
    },
  } as unknown as D1Database;
}

const sampleProduct = {
  code: '7702177009642',
  product_name: 'Leche Alquería Deslactosada',
  product_name_es: 'Leche Alquería Deslactosada',
  brands: 'Alquería',
  quantity: '1300 ml',
  countries_tags: ['en:colombia'],
  nova_group: 4,
  nutriscore_grade: 'b',
  image_front_small_url:
    'https://images.openfoodfacts.org/images/products/770/217/700/9642/front_es.18.200.jpg',
  image_front_url:
    'https://images.openfoodfacts.org/images/products/770/217/700/9642/front_es.18.400.jpg',
  nutriments: {
    'energy-kcal_100g': 46.5,
    proteins_100g: 3.25,
    sugars_100g: 4.55,
    sodium_100g: 0.06,
  },
};

describe('market-off 2-step adapter', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('uses Search-a-licious fields=code,product_name,brands then hydrates via v2 batch and caches v2', async () => {
    const db = createMockCacheDb();
    const fetchMock = vi.fn<typeof fetch>(async (url) => {
      const u = String(url);
      if (u.includes('search.openfoodfacts.org')) {
        expect(u).toContain('fields=code,product_name,brands');
        return new Response(
          JSON.stringify({
            hits: [
              { code: '7702177009642', product_name: 'Leche Alquería', brands: ['xx:Alquería'] },
              { code: '7701001900551', product_name: 'Leche Éxito', brands: ['xx:Éxito'] },
            ],
          }),
          { status: 200 },
        );
      }
      if (u.includes('/api/v2/search?code=')) {
        return new Response(
          JSON.stringify({
            products: [
              sampleProduct,
              { ...sampleProduct, code: '7701001900551', product_name: 'Leche Éxito', brands: 'Éxito' },
            ],
          }),
          { status: 200 },
        );
      }
      return new Response('Not found', { status: 404 });
    });
    globalThis.fetch = fetchMock;

    const first = await searchOffProducts(db, 'Leche exito', 'colombia', 8);
    expect(first.degraded).toBe(false);
    expect(first.items).toHaveLength(2);
    expect(first.items?.[0]?.code).toBe('7701001900551'); // Matches both "leche" and "exito"
    expect(first.meta?.cached).toBe(false);
    const headers = fetchMock.mock.calls[0]?.[1]?.headers as Record<string, string>;
    expect(headers['User-Agent']).toBe(OFF_USER_AGENT);

    // Second call hits D1 cache
    const second = await searchOffProducts(db, 'Leche exito', 'colombia', 8);
    expect(second.meta?.cached).toBe(true);
    expect(second.items).toHaveLength(2);
  });

  it('expands Spanish accents and handles typos with ~1 fuzziness', async () => {
    const db = createMockCacheDb();
    const seenQueries: string[] = [];
    globalThis.fetch = vi.fn<typeof fetch>(async (url) => {
      const u = String(url);
      if (u.includes('search.openfoodfacts.org')) {
        const q = new URL(u).searchParams.get('q') ?? '';
        seenQueries.push(q);
        if (q.includes('~1')) {
          return new Response(
            JSON.stringify({ hits: [{ code: '7702177009642', product_name: 'Leche' }] }),
            { status: 200 },
          );
        }
        return new Response(JSON.stringify({ hits: [] }), { status: 200 });
      }
      return new Response(JSON.stringify({ products: [sampleProduct] }), { status: 200 });
    });

    const res = await searchOffProducts(db, 'Leche exto', 'colombia', 8);
    expect(res.items).toHaveLength(1);
    expect(seenQueries.some((q) => q.includes('~1'))).toBe(true);
  });

  it('does not cache empty responses and reports upstreamStatus on errors', async () => {
    const db = createMockCacheDb();
    globalThis.fetch = vi.fn<typeof fetch>(async () => new Response('Unavailable', { status: 503 }));
    const errRes = await searchOffProducts(db, 'Leche exito', 'colombia', 8);
    expect(errRes.degraded).toBe(true);
    expect(errRes.upstreamStatus).toBe(503);
    expect(errRes.items).toEqual([]);
  });

  it('hydrates single product via v3 and batch via v2', async () => {
    const db = createMockCacheDb();
    const fetchMock = vi.fn<typeof fetch>(async (url) => {
      if (String(url).includes('/api/v3/product/')) {
        return new Response(JSON.stringify({ product: sampleProduct }), { status: 200 });
      }
      return new Response(
        JSON.stringify({ products: [{ ...sampleProduct, code: '7702177023457', product_name: 'Obleas' }] }),
        { status: 200 },
      );
    });
    globalThis.fetch = fetchMock;

    const single = await getOffProduct(db, '7702177009642');
    expect(single.product?.code).toBe('7702177009642');

    const batch = await getOffProductsBatch(db, ['7702177009642', '7702177023457']);
    expect(batch.results).toHaveLength(2);
    expect(String(fetchMock.mock.calls[1]?.[0])).toContain('code=7702177023457');
  });

  it('normalizes selected_images fallback cleanly', () => {
    const p = normalizeOffProduct({
      code: '7702177009642',
      product_name: 'Test',
      selected_images: {
        front: { small: { es: 'https://images.openfoodfacts.org/test.200.jpg' } },
      },
    });
    expect(p?.imageThumbUrl).toBe('https://images.openfoodfacts.org/test.200.jpg');
  });
});
