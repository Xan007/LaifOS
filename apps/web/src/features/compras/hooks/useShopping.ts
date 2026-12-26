import { useState, useEffect, useRef } from 'react';
import {
  activeId,
  priceBookSchema,
  shoppingListSchema,
  shoppingGroupSchema,
  shoppingPreferencesSchema,
  mergeGroupsIntoShoppingList,
  updateBook,
  type ShoppingGroup,
} from '@laifos/core';
import type { Data, Parcel, Promo, Vault } from '../types';
import { demo } from '../mocks/demo';
import { DEFAULT_WORKER_URL, radar } from '../market';
export function useShopping(vault?: Vault) {
  const [localPrefs, setLocalPrefs] = useState(() => demo.prefs);
  const prefs = vault ? shoppingPreferencesSchema.parse(vault.settings.shopping ?? {}) : localPrefs;
  async function changeCurrency(currency: NonNullable<typeof prefs.currency>) {
    const shopping = { ...prefs, currency };
    if (vault) await vault.saveSettings({ shopping });
    else {
      demo.prefs = shopping;
      setLocalPrefs(shopping);
    }
  }
  const [data, set] = useState<Data>(),
    [parcels, inbox] = useState<Parcel[]>([]),
    [offers, promote] = useState<Promo[]>([]),
    [error, fail] = useState(''),
    [offline, stale] = useState(false),
    [offersLoading, setOffersLoading] = useState(true),
    [offersReason, setOffersReason] = useState(''),
    [offersRetryKey, setOffersRetryKey] = useState(0);
  const busy = useRef(false);
  const [refresh, reload] = useState(0);
  useEffect(() => {
    if (!vault) return;
    const check = () => {
      if (!document.hidden && !busy.current) reload((n) => n + 1);
    };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [!!vault]);
  const revision = vault?.agentRevision;
  const connected = !!vault?.sync.syncState;
  const standaloneReady = !!prefs.inboxReadToken;
  const inboxReady = connected || standaloneReady;
  const inboxOpts =
    !connected && prefs.inboxReadToken
      ? { workerUrl: prefs.workerUrl || DEFAULT_WORKER_URL, readToken: prefs.inboxReadToken }
      : undefined;
  useEffect(() => {
    let alive = true;
    if (!vault) {
      set(demo.data);
      inbox(demo.parcels);
      return;
    }
    const repo = vault.getRepo();
    Promise.all([
      repo.get('shopping_list', shoppingListSchema, activeId),
      repo.list('shopping_group', shoppingGroupSchema),
      repo.list('price_book', priceBookSchema),
    ])
      .then(([list, groups, book]) => {
        if (alive)
          set({ list: list ?? { id: activeId, items: [], budgetCop: prefs.defaultBudgetCop }, groups, book });
      })
      .catch(() => alive && fail('No se pudieron abrir las compras.'));
    if (!inboxReady) inbox([]);
    if (inboxReady)
      vault.sync
        .shoppingInbox('shopping', 'GET', inboxOpts)
        .then((r) => {
          if (alive) inbox(r.items);
        })
        .catch(() => alive && fail('Buzón sin conexión. Puedes seguir con tu lista.'));
    return () => {
      alive = false;
    };
  }, [inboxReady, prefs.inboxReadToken, prefs.workerUrl, refresh, revision?.shopping_list, revision?.shopping_group, revision?.price_book]);
  useEffect(() => {
    let alive = true;
    setOffersLoading(true);
    radar(vault)
      .then((result) => {
        if (alive) {
          promote(vault ? result.items : [...demo.promos, ...result.items]);
          stale(!!result.degraded);
          setOffersReason(result.reason ?? '');
        }
      })
      .finally(() => {
        if (alive) setOffersLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [connected, prefs.workerUrl, prefs.telegramChannels.join(','), refresh, offersRetryKey]);
  async function save(patch: Partial<Data>) {
    if (!data) return false;
    if (busy.current) {
      fail('Todavía se está guardando. Inténtalo de nuevo.');
      return false;
    }
    busy.current = true;
    const next = { ...data, ...patch };
    try {
      const list = shoppingListSchema.parse(next.list);
      if (new TextEncoder().encode(JSON.stringify(list)).length > 660000) throw Error();
      next.book.forEach((p) => priceBookSchema.parse(p));
      next.groups.forEach((g) => shoppingGroupSchema.parse(g));
      const stamp = new Date().toISOString();
      const repo = vault?.getRepo();
      if (repo) {
        const iv = await repo.recordIv(activeId);
        const current = await repo.get('shopping_list', shoppingListSchema, activeId);
        if (current && JSON.stringify(current) !== JSON.stringify(data.list)) throw Error();
        for (const p of next.book)
          if (!data.book.includes(p)) await repo.put('price_book', priceBookSchema, { ...p, updatedAt: stamp });
        for (const g of next.groups)
          if (!data.groups.includes(g))
            await repo.put('shopping_group', shoppingGroupSchema, { ...g, updatedAt: stamp, deletedAt: null });
        if (patch.groups) {
          const nextIds = new Set(next.groups.map((g) => g.id));
          for (const removed of data.groups) {
            if (!nextIds.has(removed.id)) {
              await repo.put(
                'shopping_group',
                shoppingGroupSchema,
                { ...removed, updatedAt: stamp, deletedAt: stamp },
                { updatedAt: stamp, deletedAt: stamp },
              );
            }
          }
        }
        if (patch.list) await repo.put('shopping_list', shoppingListSchema, list, { expectedIv: iv });
      } else demo.data = next;
      set({ ...next, list });
      fail('');
      return true;
    } catch {
      fail('No se pudo guardar. Vuelve a abrir Compras y revisa la lista.');
      return false;
    } finally {
      busy.current = false;
    }
  }
  async function process(parcel: Parcel, apply: boolean) {
    if (!data) return;
    const { payload: p, id } = parcel,
      { groups, list } = data;
    if (apply && !list.processed?.includes(id)) {
      const patch: Partial<Data> = { list: { ...list, processed: [...(list.processed ?? []), id].slice(-100) } };
      const group: ShoppingGroup = {
        id: crypto.randomUUID(),
        name: p.groupName ?? 'Gemini',
        items: p.items,
        store: prefs.preferredStore,
      };
      if (p.action === 'save_group') patch.groups = [group, ...groups];
      else if (p.action === 'update_prices')
        patch.book = p.items.reduce((book, x) => updateBook(book, x, x.estimatedPriceCop!, 'web').book, data.book);
      else
        patch.list = {
          ...patch.list!,
          budgetCop: p.budgetCop ?? list.budgetCop,
          items: mergeGroupsIntoShoppingList(p.action === 'replace_list' ? [] : list.items, [group], data.book),
        };
      if (!(await save(patch))) return;
    }
    try {
      await vault?.sync.shoppingInbox(`shopping/${id}`, 'DELETE', inboxOpts);
      const rest = parcels.filter((x) => x.id !== id);
      if (!vault) demo.parcels = rest;
      inbox(rest);
      return true;
    } catch {
      fail('No se pudo retirar el sobre del buzón.');
    }
  }
  return {
    data,
    error,
    save,
    prefs,
    changeCurrency,
    parcels,
    offers,
    offersLoading,
    offline,
    offersReason,
    retryOffers: () => setOffersRetryKey((n) => n + 1),
    process,
  };
}
