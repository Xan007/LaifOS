import type { Hono } from 'hono';
import { z } from 'zod';
import { aisles } from '../../../packages/core/src/schemas/shopping.ts';
import type { Env, AppVariables } from './types.ts';
import { product, normalized, searchKey, search } from './market-exito.ts';
import { getOffProduct, getOffProductsBatch, searchOffProducts } from './market-off.ts';
import { promos, handle } from './market-promos.ts';

const label = z.string().trim().min(1).max(120);
const ingest = z.union([
  z.object({ q: label, items: z.array(product.strict()).min(1).max(20) }).strict(),
  z
    .object({
      promos: z
        .array(
          z
            .object({
              title: label,
              categories: z.array(aisles),
              paymentMethod: label.optional(),
              discountPercent: z.number().min(1).max(100).optional(),
            })
            .strict(),
        )
        .min(1)
        .max(10),
    })
    .strict(),
]);

export function registerMarketRoutes<V extends AppVariables>(
  app: Hono<{ Bindings: Env; Variables: V }>,
): void {
  app.post('/market/promos/ingest', async (c) => {
    const data = ingest.safeParse(await c.req.json().catch(() => null)).data;
    if (!data) return c.json({ error: 'INVALID_DATA' }, 400);
    const db = c.env.DB;
    if ('q' in data) {
      await db
        .prepare('INSERT OR REPLACE INTO market_product_cache VALUES(?,?,?)')
        .bind(
          searchKey(data.q),
          JSON.stringify(data.items.map((p) => ({ ...normalized(p), reported: true }))),
          Date.now(),
        )
        .run();
    } else {
      await db.batch(
        data.promos.map((p) =>
          db
            .prepare('INSERT OR REPLACE INTO market_promos_cache VALUES(?,?,?,?)')
            .bind(
              'public:' + p.title,
              'public',
              JSON.stringify({ ...p, sourceChannel: 'Reporte externo', publishedAt: new Date().toISOString() }),
              Date.now(),
            ),
        ),
      );
    }
    return c.json({ ok: true });
  });

  app.get('/market/exito/search', async (c) => {
    const q = label.safeParse(c.req.query('q')).data;
    if (!q || /^\.+$/.test(q)) return c.json({ error: 'INVALID_QUERY' }, 400);
    return c.json(await search(c.env.DB, q, Math.min(20, Math.max(1, Number(c.req.query('limit')) || 8))));
  });

  app.get('/market/nutrition', async (c) => {
    const ean = c.req.query('ean')?.trim() ?? '';
    if (ean) {
      if (!/^(?:\d{8}|\d{12,14})$/.test(ean)) return c.json({ error: 'INVALID_EAN' }, 400);
      const res = await getOffProduct(c.env.DB, ean, 'colombia');
      return c.json({ items: res.product ? [res.product] : [], degraded: res.degraded });
    }
    const q = label.safeParse(c.req.query('q')).data;
    if (!q || /^\.+$/.test(q)) return c.json({ error: 'INVALID_QUERY' }, 400);
    const res = await searchOffProducts(c.env.DB, q, 'colombia', 8);
    return c.json({ items: res.items ?? res.results, degraded: res.degraded, reason: res.reason });
  });

  app.get('/market/off/search', async (c) => {
    const q = label.safeParse(c.req.query('q')).data;
    if (!q || /^\.+$/.test(q) || q.length < 2) return c.json({ error: 'INVALID_QUERY' }, 400);
    const country = c.req.query('country')?.trim().toLowerCase() || 'colombia';
    const limit = Math.min(15, Math.max(1, Number(c.req.query('limit')) || 8));
    return c.json(await searchOffProducts(c.env.DB, q, country, limit));
  });

  app.get('/market/off/product/:ean', async (c) => {
    const ean = c.req.param('ean').trim();
    if (!/^\d{8,14}$/.test(ean)) return c.json({ error: 'INVALID_EAN' }, 400);
    const country = c.req.query('country')?.trim().toLowerCase() || 'colombia';
    const result = await getOffProduct(c.env.DB, ean, country);
    if (!result.product) return c.json(result, result.degraded ? 200 : 404);
    return c.json(result);
  });

  app.get('/market/off/products', async (c) => {
    const rawCodes = (c.req.query('codes') ?? '').split(',').filter(Boolean);
    const country = c.req.query('country')?.trim().toLowerCase() || 'colombia';
    return c.json(await getOffProductsBatch(c.env.DB, rawCodes, country));
  });

  app.get('/market/promos', async (c) =>
    c.json(
      await promos(
        c.env.DB,
        (c.req.query('channels') ?? '')
          .toLowerCase()
          .split(',')
          .filter((x) => handle.test(x))
          .slice(0, 5),
        (c.req.query('cards') ?? '').split(','),
      ),
    ),
  );
}
