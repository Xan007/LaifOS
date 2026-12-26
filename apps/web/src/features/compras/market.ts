import {
  calendar,
  shoppingPreferencesSchema,
  activeId,
  shoppingListSchema,
  type OffProduct,
  type OffSearchResponse,
  type ShoppingItem,
} from '@laifos/core';
import type { Promo, Vault } from './types';

export const DEFAULT_WORKER_URL = (
  import.meta.env.VITE_API_URL ||
  import.meta.env.VITE_SYNC_SERVER_URL ||
  'https://laifos-api.workzen.workers.dev'
).replace(/\/+$/, '');

export function resolveWorkerBase(vault?: Vault): string {
  return (
    vault?.settings.shopping?.workerUrl ||
    vault?.sync.syncState?.serverUrl ||
    DEFAULT_WORKER_URL
  ).replace(/\/+$/, '');
}

export async function market<T>(
  vault: Vault | undefined,
  path: string,
): Promise<{ items: T[]; source?: string; reason?: string; degraded?: boolean; degradedTelegram?: boolean }> {
  const base = resolveWorkerBase(vault);
  const url = base + '/api/market/' + path;
  let r: Response;
  try {
    r = await fetch(url, {
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(12000),
    });
  } catch (err) {
    const isTimeout = err instanceof DOMException && err.name === 'TimeoutError';
    throw new Error(isTimeout ? 'El Worker tardó demasiado en responder.' : 'No se pudo conectar con el Worker.');
  }
  if (!r.ok) {
    throw new Error(`El Worker respondió HTTP ${r.status}.`);
  }
  return r.json();
}

export async function testWorkerConnection(workerUrl?: string): Promise<{ ok: boolean; message: string }> {
  const base = (workerUrl?.trim() || DEFAULT_WORKER_URL).replace(/\/+$/, '');
  try {
    const r = await fetch(base + '/api/market/promos?cards=mastercard,tarjeta_exito,bancolombia,visa,nequi,efectivo', {
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(8000),
    });
    if (!r.ok) return { ok: false, message: `El Worker respondió HTTP ${r.status}.` };
    const body = (await r.json()) as { items?: unknown[]; degradedTelegram?: boolean };
    const count = Array.isArray(body.items) ? body.items.length : 0;
    return {
      ok: true,
      message: body.degradedTelegram
        ? `Conectado (${count} ofertas del calendario; algún canal de Telegram no respondió).`
        : `Conectado (${count} ofertas disponibles).`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Error de red';
    return { ok: false, message: `No se pudo conectar: ${msg}` };
  }
}

export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Bogota' });
export const matches = (p: Promo, items: ShoppingItem[]) =>
  items
    .filter(
      (i) => p.categories.includes(i.aisle) || (p.summary ?? p.title).toLowerCase().includes(i.name.toLowerCase()),
    )
    .map((i) => i.name);

export async function radar(vault?: Vault) {
  const pref = shoppingPreferencesSchema.parse(vault?.settings.shopping ?? {});
  const filter = (p: Promo) => !p.paymentMethod || pref.paymentMethods.includes(p.paymentMethod);
  if (!vault) return { items: calendar().filter(filter) as Promo[], degraded: false, reason: '' };
  try {
    const data = await market<Promo>(
      vault,
      'promos?cards=mastercard,tarjeta_exito,bancolombia,visa,nequi,efectivo&channels=' +
        encodeURIComponent(pref.telegramChannels.join(',')),
    );
    const items = data.items.filter(filter);
    if (data.source === 'worker') {
      return {
        items,
        degraded: false,
        reason: data.degradedTelegram ? 'Calendario activo. Algún canal de Telegram no respondió ahora.' : '',
      };
    }
    return { items, degraded: !!data.degraded, reason: data.degraded ? 'Mostrando calendario local.' : '' };
  } catch (err) {
    if (import.meta.env.DEV) console.warn('[laifos:promos] fallback to local calendar:', err);
    const detail = err instanceof Error ? err.message : 'No se pudo consultar el Worker.';
    return { items: calendar().filter(filter), degraded: true, reason: `${detail} Mostrando calendario local.` };
  }
}

import { confirmAction } from '../../components/ui/ConfirmAction';
export async function agentMarket(vault: Vault, q: unknown) {
  const p = vault.settings.shopping;
  if (
    !await confirmAction(
      typeof q === 'string'
        ? 'Buscar en Éxito mediante el Worker: ' + q
        : 'Consultar radar en el Worker con estos canales: ' + [...(p?.telegramChannels ?? [])].join(', '),
      'Consultar',
    )
  )
    throw Error();
  if (typeof q === 'string') return market(vault, 'exito/search?q=' + encodeURIComponent(q));
  const list = await vault.getRepo().get('shopping_list', shoppingListSchema, activeId);
  return (await radar(vault)).items.map((p) => ({ ...p, products: matches(p, list?.items ?? []) }));
}

export async function searchOff(
  vault: Vault | undefined,
  q: string,
  options?: { country?: string; limit?: number; signal?: AbortSignal },
): Promise<OffSearchResponse> {
  const base = resolveWorkerBase(vault);
  const country = options?.country ?? 'colombia';
  const limit = options?.limit ?? 8;
  const url =
    `${base}/api/market/off/search?q=${encodeURIComponent(q.trim())}` +
    `&country=${encodeURIComponent(country)}&limit=${limit}`;
  try {
    const r = await fetch(url, {
      credentials: 'omit',
      redirect: 'error',
      signal: options?.signal ?? AbortSignal.timeout(8000),
    });
    if (!r.ok) {
      return { results: [], items: [], degraded: true, upstreamStatus: r.status, reason: `HTTP ${r.status}` };
    }
    const body = (await r.json()) as OffSearchResponse;
    const list = body.items ?? body.results ?? [];
    return { ...body, results: list, items: list };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    return { results: [], items: [], degraded: true, upstreamStatus: 'timeout', reason: 'Error de conexión' };
  }
}

export async function fetchOffProduct(
  vault: Vault | undefined,
  ean: string,
  signal?: AbortSignal,
): Promise<{ product: OffProduct | null; degraded: boolean }> {
  const base = resolveWorkerBase(vault);
  try {
    const r = await fetch(`${base}/api/market/off/product/${encodeURIComponent(ean.trim())}`, {
      credentials: 'omit',
      redirect: 'error',
      signal: signal ?? AbortSignal.timeout(5000),
    });
    if (!r.ok) return { product: null, degraded: true };
    return (await r.json()) as { product: OffProduct | null; degraded: boolean };
  } catch {
    return { product: null, degraded: true };
  }
}

export async function fetchOffProductsBatch(
  vault: Vault | undefined,
  codes: string[],
): Promise<OffSearchResponse> {
  if (!codes.length) return { results: [], degraded: false };
  const base = resolveWorkerBase(vault);
  try {
    const r = await fetch(`${base}/api/market/off/products?codes=${encodeURIComponent(codes.slice(0, 15).join(','))}`, {
      credentials: 'omit',
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    });
    if (!r.ok) return { results: [], degraded: true };
    return (await r.json()) as OffSearchResponse;
  } catch {
    return { results: [], degraded: true };
  }
}
