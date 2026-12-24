import type { OffProduct } from '../../../packages/core/src/shopping/off.ts';

export const OFF_USER_AGENT = 'LaifOS/1.0 (https://laifos.app)';
export const SEARCH_TTL_MS = 24 * 60 * 60 * 1000;
export const PRODUCT_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 4500;

export const DISCOVER_FIELDS = 'code,product_name,brands';
export const PRODUCT_FIELDS =
  'code,product_name,product_name_es,brands,quantity,product_quantity,product_quantity_unit,nutriments,nova_group,nutriscore_grade,image_front_small_url,image_front_url,ingredients_text_es,countries_tags';
export const BATCH_FIELDS =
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

export function stripAccents(s: string): string {
  return s.normalize('NFD').replace(/\p{M}/gu, '');
}

export function sanitizeLucene(input: string): string {
  return input
    .replace(/[+\-&|!(){}[\]^"~*?:\\/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function expandToken(raw: string): string {
  const plain = stripAccents(raw).toLowerCase();
  const variants = ACCENT_MAP[plain];
  if (variants) return `(${variants.join(' OR ')})`;
  return raw;
}

export function fuzzyToken(raw: string): string {
  const plain = stripAccents(raw).toLowerCase();
  const variants = ACCENT_MAP[plain];
  if (variants) {
    return `(${variants.map((v) => (v.length >= 4 ? `${v}~1` : v)).join(' OR ')})`;
  }
  return raw.length >= 4 ? `${raw}~1` : raw;
}

export async function readOffCache<T>(db: D1Database, key: string): Promise<{ value: T; fresh: boolean } | null> {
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

export async function writeOffCache(db: D1Database, key: string, value: unknown, ttlMs: number): Promise<void> {
  try {
    await db
      .prepare('INSERT OR REPLACE INTO off_cache (key, body, expires_at) VALUES (?,?,?)')
      .bind(key, JSON.stringify(value), Date.now() + ttlMs)
      .run();
  } catch {
    // Best-effort cache write
  }
}

export class UpstreamError extends Error {
  status: number | 'timeout';
  constructor(status: number | 'timeout') {
    super(`OFF_${status}`);
    this.status = status;
  }
}

export async function fetchOffJson(url: string): Promise<unknown> {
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

export function extractRawList(payload: unknown): unknown[] {
  if (!payload || typeof payload !== 'object') return [];
  const p = payload as Record<string, unknown>;
  if (Array.isArray(p.hits)) return p.hits;
  if (Array.isArray(p.products)) return p.products;
  return [];
}

export function scoreOffProduct(p: OffProduct, plainTokens: string[]): number {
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
