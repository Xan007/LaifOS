import { Hono } from 'hono';
import { z } from 'zod';
import { importPublicKeySpki, sealOfflineNote } from '@laifos/crypto';
import { incomingSchema, aisles } from '../../../packages/core/src/schemas/shopping.ts';
import type { Env, AppVariables } from './types.ts';
import { requireAuth } from './middleware/auth.ts';
import { generateSessionToken, hashToken } from './security/server-crypto.ts';
import { InMemoryRateLimiter } from './security/rate-limit.ts';
import { product, normalized, searchKey, search, hour } from './market-exito.ts';
import { getOffProduct, getOffProductsBatch, searchOffProducts } from './market-off.ts';
import { promos, handle } from './market-promos.ts';

type IngestTarget = {
  kind: 'vault' | 'standalone';
  id: string;
  rsa_public_key: string;
  token_hash: string;
};

type StandaloneRow = {
  box_id: string;
  read_token_hash: string;
  ingest_token_hash: string;
  rsa_public_key: string;
};

export const shopping = new Hono<{
  Bindings: Env;
  Variables: AppVariables & { ingest?: IngestTarget };
}>();

const limiter = new InMemoryRateLimiter(60000, 30);

async function getStandaloneByReadToken(db: D1Database, authHeader: string | undefined) {
  const token = authHeader?.match(/^Bearer (laifos_box_\S+)$/)?.[1];
  if (!token) return null;
  return db
    .prepare('SELECT box_id, read_token_hash, ingest_token_hash, rsa_public_key FROM standalone_shopping_tokens WHERE read_token_hash=?')
    .bind(await hashToken(token))
    .first<StandaloneRow>();
}

const registerSchema = z.object({ rsaPublicKey: z.string().min(1).max(4096) }).strict();

const MAX_STANDALONE_BOXES = 200;

shopping.post('/inbox/standalone/register', async (c) => {
  if (!limiter.check(c.req.header('CF-Connecting-IP') ?? 'local').allowed) {
    return c.json({ error: 'RATE_LIMIT' }, 429);
  }
  const parsed = registerSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'INVALID_KEY' }, 400);
  try {
    await importPublicKeySpki(parsed.data.rsaPublicKey);
  } catch {
    return c.json({ error: 'INVALID_KEY' }, 400);
  }
  const countRow = await c.env.DB.prepare('SELECT COUNT(*) AS cnt FROM standalone_shopping_tokens').first<{ cnt: number }>();
  if ((countRow?.cnt ?? 0) >= MAX_STANDALONE_BOXES) {
    return c.json({ error: 'QUOTA_EXCEEDED' }, 429);
  }
  const boxId = crypto.randomUUID();
  const readToken = 'laifos_box_' + (await generateSessionToken()).token;
  const ingestToken = 'laifos_ingest_' + (await generateSessionToken()).token;
  await c.env.DB.prepare(
    'INSERT INTO standalone_shopping_tokens (box_id, read_token_hash, ingest_token_hash, rsa_public_key, created_at) VALUES (?,?,?,?,?)',
  )
    .bind(boxId, await hashToken(readToken), await hashToken(ingestToken), parsed.data.rsaPublicKey, Date.now())
    .run();
  return c.json({ readToken, ingestToken }, 201);
});

const vaultAuth = requireAuth();

shopping.post('/inbox/token', async (c, next) => {
  const standalone = await getStandaloneByReadToken(c.env.DB, c.req.header('Authorization'));
  if (standalone) {
    const body = await c.req.json().catch(() => null);
    let rsaKey = standalone.rsa_public_key;
    if (body && typeof body === 'object' && 'rsaPublicKey' in body && typeof body.rsaPublicKey === 'string') {
      try {
        await importPublicKeySpki(body.rsaPublicKey);
        rsaKey = body.rsaPublicKey;
      } catch {
        return c.json({ error: 'INVALID_KEY' }, 400);
      }
    }
    const token = 'laifos_ingest_' + (await generateSessionToken()).token;
    await c.env.DB.prepare('UPDATE standalone_shopping_tokens SET ingest_token_hash=?, rsa_public_key=? WHERE box_id=?')
      .bind(await hashToken(token), rsaKey, standalone.box_id)
      .run();
    return c.json({ token });
  }
  return vaultAuth(c, next);
}, async (c) => {
  const db = c.env.DB;
  const id = c.get('session').vaultId;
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

shopping.delete('/inbox/token', async (c, next) => {
  const standalone = await getStandaloneByReadToken(c.env.DB, c.req.header('Authorization'));
  if (standalone) {
    await c.env.DB.prepare('DELETE FROM standalone_shopping_tokens WHERE box_id=?').bind(standalone.box_id).run();
    return c.json({ ok: true });
  }
  return vaultAuth(c, next);
}, async (c) => {
  await c.env.DB.prepare('DELETE FROM shopping_tokens WHERE vault_id=?').bind(c.get('session').vaultId).run();
  return c.json({ ok: true });
});

shopping.get('/inbox/shopping', async (c, next) => {
  const standalone = await getStandaloneByReadToken(c.env.DB, c.req.header('Authorization'));
  if (standalone) {
    const rows = await c.env.DB.prepare(
      'SELECT id, envelope FROM standalone_sealed_inbox WHERE box_id=? AND expires>? ORDER BY expires LIMIT 16',
    )
      .bind(standalone.box_id, Date.now())
      .all<{ id: string; envelope: string }>();
    return c.json({ items: rows.results.map((r) => ({ id: r.id, envelope: JSON.parse(r.envelope) })) });
  }
  return vaultAuth(c, next);
}, async (c) => {
  const rows = await c.env.DB.prepare(
    'SELECT id,envelope FROM sealed_shopping_inbox WHERE vault_id=? AND expires>? ORDER BY expires LIMIT 16',
  )
    .bind(c.get('session').vaultId, Date.now())
    .all<{ id: string; envelope: string }>();
  return c.json({ items: rows.results.map((r) => ({ id: r.id, envelope: JSON.parse(r.envelope) })) });
});

shopping.delete('/inbox/shopping/:id', async (c, next) => {
  const standalone = await getStandaloneByReadToken(c.env.DB, c.req.header('Authorization'));
  if (standalone) {
    await c.env.DB.prepare('DELETE FROM standalone_sealed_inbox WHERE box_id=? AND id=?')
      .bind(standalone.box_id, c.req.param('id'))
      .run();
    return c.json({ ok: true });
  }
  return vaultAuth(c, next);
}, async (c) => {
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
    if (!token) return c.json({ error: 'UNAUTHORIZED' }, 401);
    const tokenHash = await hashToken(token);
    const vaultRow = await c.env.DB.prepare('SELECT vault_id, rsa_public_key, token_hash FROM shopping_tokens WHERE token_hash=?')
      .bind(tokenHash)
      .first<{ vault_id: string; rsa_public_key: string; token_hash: string }>();
    if (vaultRow) {
      c.set('ingest', {
        kind: 'vault',
        id: vaultRow.vault_id,
        rsa_public_key: vaultRow.rsa_public_key,
        token_hash: vaultRow.token_hash,
      });
    } else {
      const standaloneRow = await c.env.DB.prepare(
        'SELECT box_id, rsa_public_key, ingest_token_hash FROM standalone_shopping_tokens WHERE ingest_token_hash=?',
      )
        .bind(tokenHash)
        .first<{ box_id: string; rsa_public_key: string; ingest_token_hash: string }>();
      if (!standaloneRow) return c.json({ error: 'UNAUTHORIZED' }, 401);
      c.set('ingest', {
        kind: 'standalone',
        id: standaloneRow.box_id,
        rsa_public_key: standaloneRow.rsa_public_key,
        token_hash: standaloneRow.ingest_token_hash,
      });
    }
  }
  await next();
});

shopping.post('/inbox/shopping', async (c) => {
  const input = incomingSchema.safeParse(await c.req.json().catch(() => null));
  if (!input.success) return c.json({ error: 'INVALID_LIST' }, 400);
  const row = c.get('ingest');
  if (!row) return c.json({ error: 'UNAUTHORIZED' }, 401);
  const id = crypto.randomUUID();
  const envelope = await sealOfflineNote(
    await importPublicKeySpki(row.rsa_public_key),
    JSON.stringify({ id, payload: input.data }),
  );
  const expires = Date.now() + 336 * hour;
  const now = Date.now();
  const result =
    row.kind === 'standalone'
      ? await c.env.DB.prepare(
          'INSERT INTO standalone_sealed_inbox SELECT ?,box_id,?,? FROM standalone_shopping_tokens WHERE ingest_token_hash=? AND (SELECT count(*) FROM standalone_sealed_inbox WHERE box_id=? AND expires>?)<64',
        )
          .bind(id, JSON.stringify(envelope), expires, row.token_hash, row.id, now)
          .run()
      : await c.env.DB.prepare(
          'INSERT INTO sealed_shopping_inbox SELECT ?,vault_id,?,? FROM shopping_tokens WHERE token_hash=? AND (SELECT count(*) FROM sealed_shopping_inbox WHERE vault_id=? AND expires>?)<64',
        )
          .bind(id, JSON.stringify(envelope), expires, row.token_hash, row.id, now)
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

shopping.get('/market/off/search', async (c) => {
  const q = label.safeParse(c.req.query('q')).data;
  if (!q || /^\.+$/.test(q) || q.length < 2) return c.json({ error: 'INVALID_QUERY' }, 400);
  const country = c.req.query('country')?.trim().toLowerCase() || 'colombia';
  const limit = Math.min(15, Math.max(1, Number(c.req.query('limit')) || 8));
  return c.json(await searchOffProducts(c.env.DB, q, country, limit));
});

shopping.get('/market/off/product/:ean', async (c) => {
  const ean = c.req.param('ean').trim();
  if (!/^\d{8,14}$/.test(ean)) return c.json({ error: 'INVALID_EAN' }, 400);
  const country = c.req.query('country')?.trim().toLowerCase() || 'colombia';
  const result = await getOffProduct(c.env.DB, ean, country);
  if (!result.product) return c.json(result, result.degraded ? 200 : 404);
  return c.json(result);
});

shopping.get('/market/off/products', async (c) => {
  const rawCodes = (c.req.query('codes') ?? '').split(',').filter(Boolean);
  const country = c.req.query('country')?.trim().toLowerCase() || 'colombia';
  return c.json(await getOffProductsBatch(c.env.DB, rawCodes, country));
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
