import { download, hour } from './market-exito.ts';
export const handle = /^\w{5,32}$/;
import { calendar } from '../../../packages/core/src/shopping/calendar.ts';
export { calendar };
export function parseTelegram(html: string, channel: string) {
  return html
    .split('data-post="')
    .slice(1)
    .flatMap((block) => {
      const post = block.match(/^(\w+)\/(\d+)"/);
      const publishedAt = block.match(/<time[^>]*datetime="([^"]+)"/)?.[1];
      const summary = block
        .match(/tgme_widget_message_text[^>]*>([\s\S]*?)<\/div>/)?.[1]
        .replace(/<[^>]*>/g, ' ')
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 500);
      if (
        post?.[1].toLowerCase() !== channel.toLowerCase() ||
        !publishedAt ||
        !Number.isFinite(Date.parse(publishedAt)) ||
        !summary ||
        !/[ée]xito|mastercard|bancolombia|\bvisa\b|mercado|descuento|%/i.test(summary)
      )
        return [];
      const paymentMethod = summary
        .match(/mastercard|tarjeta [ée]xito|bancolombia|\bvisa\b|nequi/i)?.[0]
        .toLowerCase()
        .replace(/ [ée]/, '_e');
      const categories = [
        /pollo|carne|pescado/i.test(summary) && 'proteinas',
        /fruta|verdura/i.test(summary) && 'frutas_verduras',
        /leche|queso/i.test(summary) && 'lacteos',
        /arroz|aceite/i.test(summary) && 'despensa',
      ].filter(Boolean);
      return [
        {
          sourceChannel: channel,
          title: summary.slice(0, 90),
          summary,
          paymentMethod,
          categories,
          discountPercent: Number(summary.match(/(\d{1,2})\s*%/)?.[1]) || undefined,
          publishedAt,
          postUrl: 'https://t.me/' + channel + '/' + post[2],
        },
      ];
    });
}
async function refresh(db: D1Database, ch: string) {
  const rows = parseTelegram(await download('t.me', '/s/' + ch), ch)
    .filter((p) => Date.parse(p.publishedAt) > Date.now() - 48 * hour)
    .slice(-15);
  await db.batch([
    ...rows.map((p) =>
      db
        .prepare('INSERT OR REPLACE INTO market_promos_cache VALUES(?,?,?,?)')
        .bind(p.postUrl, ch, JSON.stringify(p), Date.parse(p.publishedAt)),
    ),
    db.prepare('UPDATE market_channels SET refreshed=? WHERE handle=?').bind(Date.now(), ch),
  ]);
}
export async function promos(db: D1Database, channels: string[], cards: string[]) {
  const filter = (p: { paymentMethod?: string }) => !p.paymentMethod || cards.includes(p.paymentMethod);
  const rows = calendar().filter(filter);
  let degraded = false;
  try {
    await Promise.all(
      [...new Set(channels)].map(async (ch) => {
        await db
          .prepare(
            'INSERT INTO market_channels VALUES(?,?,0) ON CONFLICT(handle) DO UPDATE SET requested=excluded.requested',
          )
          .bind(ch, Date.now())
          .run();
        const last = await db
          .prepare('SELECT refreshed FROM market_channels WHERE handle=?')
          .bind(ch)
          .first<number>('refreshed');
        if (!last || last < Date.now() - hour)
          await refresh(db, ch).catch(() => {
            degraded = true;
          });
      }),
    );
    const result = await db
      .prepare(
        'SELECT payload FROM market_promos_cache WHERE stamp>? AND channel IN (' +
          ['public', ...channels].map(() => '?').join(',') +
          ') ORDER BY stamp DESC LIMIT 40',
      )
      .bind(Date.now() - 48 * hour, 'public', ...channels)
      .all<{ payload: string }>();
    const merged = [...result.results.map((r) => JSON.parse(r.payload)).filter(filter), ...rows];
    return { source: 'worker' as const, degradedTelegram: degraded, degraded, items: merged, promos: merged };
  } catch {
    return { source: 'worker' as const, degradedTelegram: true, degraded: true, items: rows, promos: rows };
  }
}
export async function cleanup(db: D1Database) {
  const now = Date.now();
  await db.batch(
    [
      'DELETE FROM sealed_shopping_inbox WHERE expires<?',
      'DELETE FROM standalone_sealed_inbox WHERE expires<?',
      'DELETE FROM market_promos_cache WHERE stamp<?',
      'DELETE FROM market_channels WHERE requested<?',
      'DELETE FROM market_product_cache WHERE stamp<?',
    ].map((sql, i) => db.prepare(sql).bind(now - [0, 0, 48, 168, 720][i] * hour)),
  );
  const rows = await db
    .prepare('SELECT handle FROM market_channels ORDER BY refreshed LIMIT 8')
    .all<{ handle: string }>();
  await Promise.allSettled(rows.results.filter((r) => handle.test(r.handle)).map((r) => refresh(db, r.handle)));
}
