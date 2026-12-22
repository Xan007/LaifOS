import { Hono } from 'hono';
import { z } from 'zod';
import { importPublicKeySpki, sealOfflineNote } from '@laifos/crypto';
import { incomingSchema, aisles } from '../../../packages/core/src/schemas/shopping.ts';
import type { Env, AppVariables } from './types.ts';
import { requireAuth } from './middleware/auth.ts';
import { generateSessionToken, hashToken } from './security/server-crypto.ts';
import { InMemoryRateLimiter } from './security/rate-limit.ts';
import { product, normalized, searchKey, search, hour } from './market-exito.ts';
import { nutrition } from './market-nutrition.ts';
import { promos, handle } from './market-promos.ts';
export const shopping = new Hono<{
  Bindings: Env;
  Variables: AppVariables & { ingest: { vault_id: string; rsa_public_key: string; token_hash: string } };
}>();
const limiter = new InMemoryRateLimiter(60000, 30);
shopping.post('/inbox/token', requireAuth(), async (c) => {
  const db = c.env.DB,
    id = c.get('session').vaultId;
  const key = JSON.parse(
    (await db
      .prepare('SELECT sealed_box_public_key_json FROM vaults WHERE vault_id=?')
      .bind(id)
      .first<string>('sealed_box_public_key_json')) ?? 'null',
  );
  try {
    await importPublicKeySpki(key);
  } catch {
    return c.json({ error: 'INVALID_KEY' }, 400);
  }
  const token = 'laifos_ingest_' + (await generateSessionToken()).token;
  await db
    .prepare('INSERT OR REPLACE INTO shopping_tokens VALUES(?,?,?)')
    .bind(id, await hashToken(token), key)
    .run();
  return c.json({ token });
});
shopping.delete('/inbox/token', requireAuth(), async (c) => {
  await c.env.DB.prepare('DELETE FROM shopping_tokens WHERE vault_id=?').bind(c.get('session').vaultId).run();
  return c.json({ ok: true });
});
shopping.get('/inbox/shopping', requireAuth(), async (c) => {
  const rows = await c.env.DB.prepare(
    'SELECT id,envelope FROM sealed_shopping_inbox WHERE vault_id=? AND expires>? ORDER BY expires LIMIT 16',
  )
    .bind(c.get('session').vaultId, Date.now())
    .all<{ id: string; envelope: string }>();
  return c.json({ items: rows.results.map((r) => ({ id: r.id, envelope: JSON.parse(r.envelope) })) });
});
shopping.delete('/inbox/shopping/:id', requireAuth(), async (c) => {
  await c.env.DB.prepare('DELETE FROM sealed_shopping_inbox WHERE vault_id=? AND id=?')
    .bind(c.get('session').vaultId, c.req.param('id'))
    .run();
  return c.json({ ok: true });
});
shopping.use('*', async (c, next) => {
  if (!limiter.check(c.req.header('CF-Connecting-IP') ?? 'local').allowed)
    return c.json({ error: 'RATE_LIMIT' }, 429);
  if (c.req.method === 'POST') {
    const token = c.req.header('Authorization')?.match(/^Bearer (laifos_ingest_\S+)$/)?.[1];
    const row =
      token &&
      (await c.env.DB.prepare('SELECT * FROM shopping_tokens WHERE token_hash=?')
        .bind(await hashToken(token))
        .first<{ vault_id: string; rsa_public_key: string; token_hash: string }>());
    if (!row) return c.json({ error: 'UNAUTHORIZED' }, 401);
    c.set('ingest', row);
  }
  await next();
});
shopping.post('/inbox/shopping', async (c) => {
  const input = incomingSchema.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: 'INVALID_LIST' }, 400);
  const row = c.get('ingest'),
    id = crypto.randomUUID();
  const envelope = await sealOfflineNote(
    await importPublicKeySpki(row.rsa_public_key),
    JSON.stringify({ id, payload: input.data }),
  );
  const result = await c.env.DB.prepare(
    'INSERT INTO sealed_shopping_inbox SELECT ?,vault_id,?,? FROM shopping_tokens WHERE token_hash=? AND (SELECT count(*) FROM sealed_shopping_inbox WHERE vault_id=? AND expires>?)<64',
  )
    .bind(id, JSON.stringify(envelope), Date.now() + 336 * hour, row.token_hash, row.vault_id, Date.now())
    .run();
  if (!result.meta.changes) return c.json({ error: 'UNAVAILABLE' }, 429);
  return c.json({ ok: true }, 201);
});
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
shopping.post('/market/promos/ingest', async (c) => {
  const data = ingest.safeParse(await c.req.json().catch(() => null)).data;
  if (!data) return c.json({ error: 'INVALID_DATA' }, 400);
  const db = c.env.DB;
  if ('q' in data)
    await db
      .prepare('INSERT OR REPLACE INTO market_product_cache VALUES(?,?,?)')
      .bind(
        searchKey(data.q),
        JSON.stringify(data.items.map((p) => ({ ...normalized(p), reported: true }))),
        Date.now(),
      )
      .run();
  else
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
  return c.json({ ok: true });
});
shopping.get('/market/exito/search', async (c) => {
  const q = label.safeParse(c.req.query('q')).data;
  if (!q || /^\.+$/.test(q)) return c.json({ error: 'INVALID_QUERY' }, 400);
  return c.json(await search(c.env.DB, q, Math.min(20, Math.max(1, Number(c.req.query('limit')) || 8))));
});
shopping.get('/market/nutrition', async (c) => {
  const ean = c.req.query('ean') ?? '';
  if (!/^(?:\d{8}|\d{12,14})$/.test(ean)) return c.json({ error: 'INVALID_EAN' }, 400);
  return c.json(await nutrition(c.env.DB, ean));
});
shopping.get('/market/promos', async (c) =>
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
