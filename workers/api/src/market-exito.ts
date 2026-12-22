import { z } from 'zod';
import { readBounded } from './security/body.ts';
export const hour = 3600000;
export async function download(host: string, path: string) {
  const res = await fetch('https://' + host + path, {
    redirect: 'error',
    signal: AbortSignal.timeout(6500),
    headers: { 'User-Agent': 'LaifOS/1.0 (shopping)' },
  });
  if (!res.ok) throw Error();
  const data = await readBounded(res, 3000000);
  if (!data) throw Error();
  return new TextDecoder().decode(data);
}
export async function cached<T>(db: D1Database, key: string, hours: number, load: () => Promise<T>) {
  let row;
  try {
    row = await db
      .prepare('SELECT payload,stamp FROM market_product_cache WHERE key=?')
      .bind(key)
      .first<{ payload: string; stamp: number }>();
    if (row && Date.now() - row.stamp < hours * hour) return { items: JSON.parse(row.payload) as T, degraded: false };
    const items = await load();
    await db
      .prepare('INSERT OR REPLACE INTO market_product_cache VALUES(?,?,?)')
      .bind(key, JSON.stringify(items), Date.now())
      .run();
    return { items, degraded: false };
  } catch {
    return {
      items: row ? (JSON.parse(row.payload) as T) : [],
      degraded: true,
      reason: row ? 'Datos anteriores, confirma en tienda' : 'Fuente sin respuesta',
    };
  }
}
const label = z.string().trim().min(1).max(160);
export const product = z.object({
  name: label,
  brand: label.optional(),
  ean: z
    .string()
    .regex(/^(?:\d{8}|\d{12,14})$/)
    .optional(),
  priceCop: z.number().int().positive().max(999999999),
  listPriceCop: z.number().nonnegative().optional(),
  unitPriceLabel: label.optional(),
  imageUrl: z
    .string()
    .regex(/^https:\/\/[\w-]+\.vtexassets\.com\/arquivos\//)
    .optional(),
  url: z
    .string()
    .regex(/^https:\/\/www\.exito\.com\//)
    .optional(),
});
export function normalized(p: z.infer<typeof product>) {
  return { ...p, hasDiscount: (p.listPriceCop ?? 0) > p.priceCop, fetchedAt: new Date().toISOString() };
}
const vtex = z.array(
  z.object({
    productName: z.string(),
    brand: z.string().optional(),
    link: z.string().optional(),
    items: z.array(
      z.object({
        ean: z.string().nullish(),
        unitMultiplier: z.number().optional(),
        measurementUnit: z.string().optional(),
        images: z.array(z.object({ imageUrl: z.string() })).optional(),
        sellers: z.array(
          z.object({ commertialOffer: z.object({ Price: z.number(), ListPrice: z.number().optional() }) }),
        ),
      }),
    ),
  }),
);
export const searchKey = (q: string) => 'exito:' + q.trim().toLowerCase();
export async function search(db: D1Database, q: string, limit: number) {
  const result = await cached(db, searchKey(q), 8, async () => {
    const rows = vtex.parse(
      JSON.parse(await download('www.exito.com', '/api/catalog_system/pub/products/search/' + encodeURIComponent(q))),
    );
    const hits = rows.flatMap((r) =>
      r.items.flatMap((x) => {
        const offer = x.sellers.find((s) => s.commertialOffer.Price > 0)?.commertialOffer;
        const p = product.safeParse({
          name: r.productName,
          brand: r.brand,
          ean: x.ean || undefined,
          priceCop: offer?.Price,
          listPriceCop: offer?.ListPrice,
          url: product.shape.url.safeParse(r.link).data,
          imageUrl: product.shape.imageUrl.safeParse(x.images?.[0]?.imageUrl).data,
          unitPriceLabel: x.measurementUnit ? (x.unitMultiplier ?? 1) + ' ' + x.measurementUnit : undefined,
        });
        return p.success ? [normalized(p.data)] : [];
      }),
    );
    if (rows.length && !hits.length) throw Error();
    return hits.slice(0, 20);
  });
  return { ...result, items: result.items.slice(0, limit) };
}
