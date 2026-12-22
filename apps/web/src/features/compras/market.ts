import { calendar, shoppingPreferencesSchema, activeId, shoppingListSchema, type ShoppingItem } from '@laifos/core';
import type { Promo, Vault } from './types';
export async function market<T>(
  vault: Vault | undefined,
  path: string,
): Promise<{ items: T[]; reason?: string; degraded?: boolean }> {
  if (!vault) throw Error();
  const base =
    vault?.sync.syncState?.serverUrl ??
    (import.meta.env.VITE_API_URL || import.meta.env.VITE_SYNC_SERVER_URL || location.origin);
  const r = await fetch(base.replace(/\/+$/, '') + '/api/market/' + path, {
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(12000),
  });
  if (!r.ok) throw Error();
  return r.json();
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
  if (!vault) return { items: calendar().filter(filter) as Promo[], degraded: false };
  try {
    const data = await market<Promo>(
      vault,
      'promos?cards=mastercard,tarjeta_exito,bancolombia,visa,nequi,efectivo&channels=' +
        encodeURIComponent(pref.telegramChannels.join(',')),
    );
    return { ...data, items: data.items.filter(filter) };
  } catch {
    return { items: calendar().filter(filter), degraded: true };
  }
}
export async function agentMarket(vault: Vault, q: unknown) {
  const p = vault.settings.shopping;
  if (
    !window.confirm(
      typeof q === 'string'
        ? 'Buscar en Éxito mediante el Worker: ' + q
        : 'Consultar radar en el Worker con estos canales: ' + [...(p?.telegramChannels ?? [])].join(', '),
    )
  )
    throw Error();
  if (typeof q === 'string') return market(vault, 'exito/search?q=' + encodeURIComponent(q));
  const list = await vault.getRepo().get('shopping_list', shoppingListSchema, activeId);
  return (await radar(vault)).items.map((p) => ({ ...p, products: matches(p, list?.items ?? []) }));
}
