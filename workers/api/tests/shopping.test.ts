import { expect, it, vi, afterEach } from 'vitest';
import {
  generateSealedBoxKeyPair,
  exportPublicKeySpki,
  openSealedNote,
  type SealedBoxEnvelope,
} from '@laifos/crypto';
import { createApp } from '../src/app.ts';
import { createTestEnv } from './mock-env.ts';
import { calendar, parseTelegram } from '../src/market-promos.ts';
import { search } from '../src/market-exito.ts';
import { normalizeNutrition } from '../src/market-nutrition.ts';
afterEach(() => {
  vi.unstubAllGlobals();
});
it('parses Telegram and uses Bogota dates', () => {
  const rows = calendar(new Date('2026-12-16T03:00:00Z'));
  expect(rows[0].title).toContain('Martes');
  expect(rows.some((p) => p.paymentMethod === 'mastercard')).toBe(true);
  expect(
    parseTelegram(
      '<div data-post="mercado/12"><div class="tgme_widget_message_text js-message_text">Éxito <b>20%</b> con Visa</div><time datetime="2026-01-01"></time>',
      'mercado',
    )[0],
  ).toMatchObject({ paymentMethod: 'visa', discountPercent: 20 });
});
it('converts sodium grams to mg', () => {
  expect(normalizeNutrition({ nutriments: { sodium_100g: 0.3, sodium_serving: 0.05 } }).nutrition).toMatchObject({
    sodiumMgPer100g: 300,
    sodiumMgPerServing: 50,
    healthVerdict: 'avoid',
  });
});
it('serves stale VTEX hits after a challenge', async () => {
  const { db } = await createTestEnv();
  const mock = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json([{ productName: 'Pan', items: [{ sellers: [{ commertialOffer: { Price: 100 } }] }] }]),
    )
    .mockImplementation(() => new Response('', { status: 403 }));
  vi.stubGlobal('fetch', mock);
  expect((await search(db, 'pan', 8)).items).toHaveLength(1);
  await search(db, 'pan', 8);
  expect(mock).toHaveBeenCalledTimes(1);
  await db.prepare('UPDATE market_product_cache SET stamp=0').run();
  expect(await search(db, 'pan', 8)).toMatchObject({ degraded: true, items: [{ priceCop: 100 }] });
  expect(await search(db, 'otro', 8)).toMatchObject({ degraded: true, items: [] });
});
it('separates credentials, seals before storage, deletes and revokes', async () => {
  const { db, env } = await createTestEnv(),
    app = createApp(),
    keys = await generateSealedBoxKeyPair();
  const send = (path: string, method: string, token: string, body?: unknown) =>
    app.fetch(
      new Request('https://api.test/api/' + path, {
        method,
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      env,
    );
  const reg = await send('v1/auth/register', 'POST', '', {
    accountKey: 'shopping-test',
    vaultId: crypto.randomUUID(),
    salt: 'B'.repeat(22),
    kdfParams: { v: 1, alg: 'argon2id', memorySize: 65536, iterations: 3, parallelism: 1 },
    sealedBoxPublicKey: await exportPublicKeySpki(keys.publicKey),
    authVerifier: 'A'.repeat(43),
    deviceId: 'pc-1',
  });
  expect(reg.status).toBe(201);
  const full = (await reg.json<{ token: string }>()).token;
  const token = (await (await send('inbox/token', 'POST', full)).json<{ token: string }>()).token;
  expect(token).toMatch(/^laifos_ingest_/);
  for (const path of ['inbox/shopping', 'v1/auth/sessions', 'v1/sync/pull', 'v1/sealed'])
    expect((await send(path, 'GET', token)).status).toBe(401);
  expect(JSON.stringify(await db.prepare('SELECT * FROM shopping_tokens').first())).not.toContain(token);
  expect((await send('inbox/token', 'DELETE', token)).status).toBe(401);
  expect((await send('inbox/token', 'POST', token)).status).toBe(401);
  expect((await send('inbox/shopping', 'POST', token, { action: 'replace_list', items: [] })).status).toBe(400);
  const report = { q: 'arroz', items: [{ name: 'Arroz', priceCop: 7200 }] };
  expect((await send('market/promos/ingest', 'POST', full, report)).status).toBe(401);
  expect((await send('market/promos/ingest', 'POST', token, report)).status).toBe(200);
  expect(await (await send('market/exito/search?q=arroz', 'GET', '')).json()).toMatchObject({
    items: [{ reported: true, priceCop: 7200 }],
  });
  const payload = { action: 'add_items', items: [{ name: 'Arroz especial' }] };
  expect((await send('inbox/shopping', 'POST', token, payload)).status).toBe(201);
  expect(JSON.stringify(await db.prepare('SELECT * FROM sealed_shopping_inbox').first())).not.toContain('Arroz');
  const { items } = await (
    await send('inbox/shopping', 'GET', full)
  ).json<{ items: { id: string; envelope: SealedBoxEnvelope }[] }>();
  expect(JSON.parse(await openSealedNote(keys.privateKey, items[0].envelope))).toMatchObject({ payload });
  expect((await send('inbox/shopping/' + items[0].id, 'DELETE', token)).status).toBe(401);
  await send('inbox/shopping/' + items[0].id, 'DELETE', full);
  await send('inbox/token', 'DELETE', full);
  expect((await send('inbox/shopping', 'POST', token, payload)).status).toBe(401);
}, 30000);

it('returns 200 OK with valid CORS on /api/market/promos even when Telegram fails', async () => {
  const { env } = await createTestEnv();
  const app = createApp();
  vi.stubGlobal(
    'fetch',
    vi.fn().mockRejectedValue(new Error('telegram unreachable')),
  );
  const res = await app.fetch(
    new Request('https://api.test/api/market/promos?channels=canalroto123&cards=mastercard,visa', {
      method: 'GET',
      headers: { Origin: 'http://localhost:5173' },
    }),
    env,
  );
  expect(res.status).toBe(200);
  expect(res.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5173');
  const body = (await res.json()) as { source: string; degradedTelegram: boolean; items: unknown[] };
  expect(body.source).toBe('worker');
  expect(body.degradedTelegram).toBe(true);
  expect(Array.isArray(body.items)).toBe(true);
});

it('searches Open Food Facts by product name via /api/market/nutrition?q=', async () => {
  const { env } = await createTestEnv();
  const app = createApp();
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      Response.json({
        products: [
          {
            code: '7702001001234',
            product_name: 'Crema de Leche Alquería',
            brands: 'Alquería',
            nutriments: { sodium_100g: 0.04, sugars_100g: 3.1 },
          },
        ],
      }),
    ),
  );
  const res = await app.fetch(
    new Request('https://api.test/api/market/nutrition?q=crema+de+leche', {
      headers: { Origin: 'https://laifos.pages.dev' },
    }),
    env,
  );
  expect(res.status).toBe(200);
  const body = (await res.json()) as {
    items: Array<{ name: string; code: string; sodiumVerdict?: string; nutrition?: { sodiumMg?: number; sugarG?: number } }>;
  };
  expect(body.items[0]).toMatchObject({
    name: 'Crema de Leche Alquería',
    code: '7702001001234',
    sodiumVerdict: 'low',
    nutrition: { sodiumMg: 40, sugarG: 3.1 },
  });
});
