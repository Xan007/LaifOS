import { useState, useEffect, useRef } from 'react';
import {
  ACTIVE_COOK_SESSION_ID,
  activeId,
  cookProgressKey,
  cookSessionSchema,
  priceBookSchema,
  remainingTimerMs,
  shoppingListSchema,
  shoppingGroupSchema,
  shoppingPreferencesSchema,
  mergeGroupsIntoShoppingList,
  updateBook,
  type CookSession,
  type ShoppingGroup,
} from '@laifos/core';
import type { Data, Parcel, Promo, Vault } from '../types';
import { demo } from '../mocks/demo';
import { DEFAULT_WORKER_URL, radar } from '../market';
import {
  clearActiveShoppingScratchpad,
  readActiveShoppingScratchpad,
  reconcileStoreScratchpad,
} from '../shoppingScratchpad';

const LIVE_SYNC_INTERVAL_MS = 4_000;
const LIVE_FOCUS_COOLDOWN_MS = 300;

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
    [offersRetryKey, setOffersRetryKey] = useState(0),
    [liveUpdateNotice, setLiveUpdateNotice] = useState(''),
    [activeCookSession, setActiveCookSession] = useState<CookSession | null>(null);
  const busy = useRef(false);
  const lastRemoteCheckRef = useRef(0);
  const reconciledScratchpadRef = useRef(false);
  const [refresh, reload] = useState(0);

  const revision = vault?.agentRevision;
  const repoGetter = vault?.getRepo;
  const connected = !!vault?.sync.syncState;
  const hasRemoteSync = !!vault && vault.sync.provider !== 'local';
  const standaloneReady = !!prefs.inboxReadToken;
  const inboxReady = connected || standaloneReady;
  const inboxOpts =
    !connected && prefs.inboxReadToken
      ? { workerUrl: prefs.workerUrl || DEFAULT_WORKER_URL, readToken: prefs.inboxReadToken }
      : undefined;

  // Live real-time refresh when Gemini updates via MCP (cloud sync) or HTTP inbox while Compras stays open
  useEffect(() => {
    if (!vault || (!hasRemoteSync && !inboxReady)) return;
    let alive = true;

    const checkLiveUpdates = async (force = false) => {
      if (!alive || document.hidden || busy.current) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const now = Date.now();
      if (!force && now - lastRemoteCheckRef.current < LIVE_FOCUS_COOLDOWN_MS) return;
      if (vault.sync.rateLimitUntil && now < vault.sync.rateLimitUntil) return;
      lastRemoteCheckRef.current = now;

      let remoteChanged = false;
      if (hasRemoteSync && vault.sync.syncStatus !== 'syncing') {
        try {
          const hasRemote = await vault.sync.checkRemoteSyncStatus();
          if (alive && hasRemote && !busy.current) {
            const quiet = vault.sync.syncQuiet ?? vault.sync.syncNow;
            const pulled = await quiet();
            if (alive && pulled) remoteChanged = true;
          }
        } catch {
          // Best-effort live sync; ignore transient network blips
        }
      }

      if (alive && inboxReady && !busy.current) {
        try {
          const r = await vault.sync.shoppingInbox('shopping', 'GET', inboxOpts);
          if (alive) {
            inbox((prev) => {
              const prevIds = prev.map((x) => x.id).join(',');
              const nextIds = r.items.map((x) => x.id).join(',');
              if (prevIds !== nextIds && r.items.length > prev.length) {
                setLiveUpdateNotice('Llegaron novedades de Gemini');
              }
              return r.items;
            });
          }
        } catch {
          // Keep existing inbox items silently during background poll
        }
      }

      if (alive && remoteChanged) {
        setLiveUpdateNotice('Lista actualizada desde Gemini');
        reload((n) => n + 1);
      }
    };

    const onVisibleOrFocus = () => {
      if (!document.hidden && !busy.current) {
        reload((n) => n + 1);
        void checkLiveUpdates(true);
      }
    };

    const interval = window.setInterval(() => {
      void checkLiveUpdates(false);
    }, LIVE_SYNC_INTERVAL_MS);

    document.addEventListener('visibilitychange', onVisibleOrFocus);
    window.addEventListener('focus', onVisibleOrFocus);
    window.addEventListener('pageshow', onVisibleOrFocus);
    window.addEventListener('online', onVisibleOrFocus);
    return () => {
      alive = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibleOrFocus);
      window.removeEventListener('focus', onVisibleOrFocus);
      window.removeEventListener('pageshow', onVisibleOrFocus);
      window.removeEventListener('online', onVisibleOrFocus);
    };
  }, [
    vault,
    hasRemoteSync,
    inboxReady,
    prefs.inboxReadToken,
    prefs.workerUrl,
  ]);

  useEffect(() => {
    let alive = true;
    if (!vault || !repoGetter) {
      set(demo.data);
      inbox(demo.parcels);
      return;
    }
    const repo = repoGetter();
    Promise.all([
      repo.get('shopping_list', shoppingListSchema, activeId),
      repo.list('shopping_group', shoppingGroupSchema),
      repo.list('price_book', priceBookSchema),
      repo.get('cook_session', cookSessionSchema, ACTIVE_COOK_SESSION_ID).catch(() => null),
    ])
      .then(async ([list, groups, book, cookSession]) => {
        if (!alive) return;
        const now = Date.now();
        const isFreshActive =
          Boolean(cookSession && cookSession.status === 'active') &&
          ((cookSession?.timers ?? []).some((t) => t.pausedRemainingMs == null && remainingTimerMs(t, now) > 0) ||
            !cookSession?.updatedAt ||
            now - new Date(cookSession.updatedAt).getTime() < 6 * 60 * 60 * 1000);
        setActiveCookSession(isFreshActive ? cookSession : null);
        const activeList = list ?? { id: activeId, items: [], budgetCop: prefs.defaultBudgetCop };
        // Reconcile any store edits/checkout completed while the vault was in Split-Lock
        const scratch = !reconciledScratchpadRef.current ? readActiveShoppingScratchpad() : null;
        if (scratch?.kind === 'store' && scratch.status === 'pending_save') {
          reconciledScratchpadRef.current = true;
          const reconciled = reconcileStoreScratchpad(activeList, book, scratch);
          const stamp = new Date().toISOString();
          try {
            const iv = await repo.recordIv(activeId);
            for (const p of reconciled.book) {
              if (!book.includes(p)) await repo.put('price_book', priceBookSchema, { ...p, updatedAt: stamp });
            }
            await repo.put('shopping_list', shoppingListSchema, reconciled.list, { expectedIv: iv });
            clearActiveShoppingScratchpad();
            if (alive) {
              set({ list: reconciled.list, groups, book: reconciled.book });
              setLiveUpdateNotice('Compra guardada en tu bóveda cifrada');
            }
            return;
          } catch {
            reconciledScratchpadRef.current = false;
          }
        }
        set({ list: activeList, groups, book });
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
  }, [
    repoGetter,
    inboxReady,
    prefs.inboxReadToken,
    prefs.workerUrl,
    refresh,
    revision?.shopping_list,
    revision?.shopping_group,
    revision?.price_book,
    revision?.cook_session,
  ]);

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

  async function clearActiveCookSession() {
    const prev = activeCookSession;
    setActiveCookSession(null);
    clearActiveShoppingScratchpad();
    if (prev?.groupId) {
      try {
        localStorage.removeItem(cookProgressKey(prev.groupId));
      } catch {
        // ignore
      }
    }
    if (!vault || !repoGetter) return;
    try {
      const stamp = new Date().toISOString();
      const repo = repoGetter();
      const current = await repo.get('cook_session', cookSessionSchema, ACTIVE_COOK_SESSION_ID).catch(() => null);
      if (current && current.status === 'active') {
        await repo.put(
          'cook_session',
          cookSessionSchema,
          {
            ...current,
            status: 'done',
            timers: [],
            activeStepIds: [],
            coachMessages: [],
            updatedBy: 'app',
            updatedAt: stamp,
            deletedAt: null,
          },
          { updatedAt: stamp, deletedAt: null },
        );
        if (hasRemoteSync) {
          const quiet = vault.sync.syncQuiet ?? vault.sync.syncNow;
          void quiet().catch(() => undefined);
        }
      }
    } catch {
      // ignore transient cleanup failure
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
    liveConnected: hasRemoteSync || inboxReady,
    liveUpdateNotice,
    clearLiveUpdateNotice: () => setLiveUpdateNotice(''),
    activeCookSession,
    clearActiveCookSession,
    retryOffers: () => setOffersRetryKey((n) => n + 1),
    process,
  };
}
