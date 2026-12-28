import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Skeleton } from '../../components/ui/Skeleton';
import { useDelayedLoading } from '../../components/ui/hooks/useDelayedLoading';
import { AnimatePresence, motion } from 'motion/react';
import {
  createGroupFromItems, findPrice, priceBookSchema,
  type ShoppingItem, type ShoppingGroup, type PriceBookEntry,
} from '@laifos/core';
import { useBackHandler } from '../../lib/navigation-history';
import { timing } from '../../lib/motion';
import { useShopping } from './hooks/useShopping';
import { useExchange } from './hooks/useExchange';
import { CurrencyContext } from './currency';
import { type Vault } from './types';
import { Budget, ShoppingHeaderActions } from './Budget';
import { useWorkspaceHeader } from '../../components/layout/WorkspaceHeaderContext';
import { Switcher } from './Controls';
import { Groups } from './Groups';
import { ShoppingList } from './ShoppingList';
import { ShoppingSheets } from './ShoppingSheets';
import { Universal } from './Universal';
import { displayDay, groupPromos } from './presentation';
import { today } from './market';
import './shopping.css';

const CookModeView = lazy(() =>
  import('./cook/CookModeView').then((m) => ({ default: m.CookModeView })),
);

export function Shopping({ vault }: { vault?: Vault }) {
  const {
    data, save, prefs, changeCurrency, error, parcels,
    offers, offersLoading, offline, offersReason, retryOffers, process,
  } = useShopping(vault);
  const [store, toggle] = useState(false);
  const [viewTab, setViewTab] = useState<'list' | 'groups'>('list');
  const [text, set] = useState('');
  const [panel, open] = useState('');
  const [name, rename] = useState('');
  const [row, focus] = useState<ShoppingItem>();
  const [group, choose] = useState<ShoppingGroup>();
  const [pendingDeleteGroup, setPendingDeleteGroup] = useState<ShoppingGroup>();
  const [viewingGroup, setViewingGroup] = useState<{ group: ShoppingGroup; tab: 'ingredients' | 'steps' }>();
  const [cooking, setCooking] = useState<{ group: ShoppingGroup; scale?: number }>();
  const cookingGroup = cooking?.group;
  const [product, inspect] = useState<PriceBookEntry>();
  const [compareInitial, setCompareInitial] = useState<PriceBookEntry>();
  const [notice, notify] = useState('');
  const [undoDelete, setUndoDelete] = useState<{ item: ShoppingItem; index: number } | null>(null);
  const undoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => () => {
    if (undoTimerRef.current !== null) clearTimeout(undoTimerRef.current);
  }, []);

  useBackHandler(store, () => toggle(false));
  useBackHandler(selecting, () => { setSelecting(false); setSelectedIds([]); });

  const fx = useExchange(prefs.currency, panel === 'Moneda');
  const showInitialSkeleton = useDelayedLoading(!data && !error, { showDelayMs: 150, minDisplayMs: 180 });
  const pendingCount = parcels.reduce((n, p) => n + p.payload.items.length, 0);
  const activeOffers = groupPromos(offers, today()).filter((p) => p.active).length;
  const cartCount = data ? data.list.items.filter((x) => x.inCart).length : 0;
  const itemCount = data ? data.list.items.length : 0;

  const handleToggleStore = (v: boolean) => {
    toggle(v);
    if (v) { setViewTab('list'); setSelecting(false); setSelectedIds([]); }
  };

  async function handleClearChecked() {
    if (!data) return;
    if (await save({ list: { ...data.list, items: data.list.items.filter((x) => !x.inCart) } })) {
      notify('Marcados retirados de la lista');
    }
  }

  async function handleDeleteItem(item: ShoppingItem) {
    if (!data) return;
    const idx = data.list.items.findIndex((x) => x.id === item.id);
    if (idx < 0) return;
    if (await save({ list: { ...data.list, items: data.list.items.filter((x) => x.id !== item.id) } })) {
      if (undoTimerRef.current !== null) clearTimeout(undoTimerRef.current);
      setUndoDelete({ item, index: idx });
      notify('');
      undoTimerRef.current = setTimeout(() => {
        undoTimerRef.current = null;
        setUndoDelete(null);
      }, 5000);
    }
  }

  async function handleUndoDelete() {
    if (!data || !undoDelete) return;
    if (undoTimerRef.current !== null) {
      clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const { item, index } = undoDelete;
    setUndoDelete(null);
    if (data.list.items.some((x) => x.id === item.id)) return;
    const next = [...data.list.items];
    next.splice(Math.min(index, next.length), 0, item);
    await save({ list: { ...data.list, items: next } });
  }

  useWorkspaceHeader(
    !cookingGroup
      ? {
          breadcrumbs: [
            { id: 'plans-root', label: 'Planes' },
            { id: 'shopping', label: store ? 'Compras (En tienda)' : 'Compras' },
          ],
          actions: data ? (
            <div className="market-header-actions">
              <ShoppingHeaderActions
                store={store} toggle={handleToggleStore} open={openPanel}
                count={pendingCount} offers={activeOffers} cartCount={cartCount} itemCount={itemCount}
                onClearChecked={() => void handleClearChecked()}
              />
            </div>
          ) : null,
        }
      : null,
  );

  if (!data) {
    if (error) return <p role="alert">{error}</p>;
    return showInitialSkeleton ? <Skeleton kind="shopping" immediate label="Abriendo compras…" /> : null;
  }

  const controls = { data, save, prefs, vault };
  const { list, book, groups } = data;
  const { items } = list;
  const promos = groupPromos(offers, today());

  function close() {
    open(''); focus(undefined); choose(undefined); setPendingDeleteGroup(undefined);
    setViewingGroup(undefined); inspect(undefined); setCompareInitial(undefined); rename('');
  }
  function show(p: PriceBookEntry) { inspect(p); open('Ficha de producto'); }
  function compareProduct(p: PriceBookEntry) {
    inspect(undefined); focus(undefined); setCompareInitial(p); open('Comparar productos');
  }
  function edit(x: ShoppingItem) {
    focus(x);
    const cached = findPrice(x, book);
    inspect(
      cached ??
        priceBookSchema.parse({
          ...x,
          id: crypto.randomUUID(),
          confirmedStorePriceCop: x.confirmedPriceCop ?? (x.priceSource === 'store' ? x.estimatedPriceCop : undefined),
          onlinePriceCop: x.priceSource !== 'store' ? x.estimatedPriceCop : undefined,
        }),
    );
    open('Editar producto');
  }
  function editGroup(g: ShoppingGroup) {
    setViewingGroup(undefined); setPendingDeleteGroup(undefined); choose(g);
    open(g.name ? 'Editar receta o grupo' : 'Nueva receta o grupo');
  }
  function requestDeleteGroup(g: ShoppingGroup) {
    choose(undefined); setViewingGroup(undefined); setPendingDeleteGroup(g); open('Borrar receta o grupo');
  }
  function inspectGroup(g: ShoppingGroup, tab: 'ingredients' | 'steps' = 'ingredients') {
    choose(undefined); setPendingDeleteGroup(undefined); setViewingGroup({ group: g, tab }); open(g.name);
  }
  function openPanel(next: string) {
    if (next === 'Guardar lista como grupo') {
      editGroup(createGroupFromItems(items, { name: '', kind: 'group', existingGroups: groups }));
      return;
    }
    open(next);
  }

  return (
    <CurrencyContext.Provider value={fx}>
      <section className="market market-page mx-auto w-full max-w-3xl">
        <div className={`compras-tabs-bar ${store ? 'store-only md:hidden' : ''}`}>
          {!store && (
            <Switcher
              label="Vista de compras"
              options={['list', 'groups'] as const}
              current={viewTab}
              select={setViewTab}
              format={(x) => (x === 'list' ? 'Lista' : 'Recetas y grupos')}
            />
          )}
          <div className="access-mobile md:!hidden">
            <ShoppingHeaderActions
              store={store}
              toggle={handleToggleStore}
              open={openPanel}
              count={pendingCount}
              offers={activeOffers}
              cartCount={cartCount}
              itemCount={itemCount}
              onClearChecked={() => void handleClearChecked()}
            />
          </div>
        </div>

        {(store || viewTab === 'list') && (
          <Budget {...controls} store={store} />
        )}

        <AnimatePresence initial={false}>
          {!store && viewTab === 'list' && (
            <motion.div key="universal" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={timing.quick}>
              <Universal {...controls} {...{ text, set, open: openPanel }} />
            </motion.div>
          )}
        </AnimatePresence>

        {prefs.currency && prefs.currency !== fx.code ? (
          <small>{fx.status} Mostrando COP.</small>
        ) : (
          fx.code !== 'COP' && fx.status.startsWith('No se') && <small>Usando la última tasa guardada.</small>
        )}
        {error && <p role="alert">{error}</p>}
        {notice && !undoDelete && (
          <motion.p role="status" className="notice" animate={{ opacity: 0 }} transition={{ ...timing.section, delay: 2 }} onAnimationComplete={() => notify('')}>
            {notice}
          </motion.p>
        )}
        {undoDelete && (
          <div role="status" className="notice notice-interactive">
            <span className="truncate">Eliminado «{undoDelete.item.name}»</span>
            <button type="button" className="notice-undo" onClick={() => void handleUndoDelete()}>
              Deshacer
            </button>
          </div>
        )}

        {!store && viewTab === 'groups' ? (
          <Groups
            {...controls} edit={editGroup} inspect={inspectGroup}
            onCook={(group) => setCooking({ group })} onDelete={requestDeleteGroup}
            loaded={(title) => { notify('Añadido a tu lista: ' + title); setViewTab('list'); }}
          />
        ) : (
          <ShoppingList
            {...controls} store={store} selecting={selecting} selectedIds={selectedIds}
            toggleSelect={(id) => setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))}
            cancelSelect={() => { setSelecting(false); setSelectedIds([]); }}
            groupSelected={() => {
              const picked = items.filter((x) => selectedIds.includes(x.id));
              setSelecting(false); setSelectedIds([]);
              if (picked.length) editGroup(createGroupFromItems(picked, { name: '', kind: 'group', existingGroups: groups }));
            }}
            edit={edit} onDeleteItem={(x) => void handleDeleteItem(x)} open={openPanel} openRecipeSteps={(g) => inspectGroup(g, 'steps')}
          />
        )}

        {!store && viewTab === 'list' && !!list.history?.length && (
          <details>
            <summary>Compras anteriores</summary>
            {list.history.map((t) => (
              <p key={t.date}>
                <time>{displayDay(new Date(t.date).toLocaleDateString('sv-SE', { timeZone: 'America/Bogota' }), today())}</time>{' '}
                <strong>{fx.money(t.totalCop)}</strong>
                <small>{t.items.map((x) => x.name).join(', ')}</small>
              </p>
            ))}
          </details>
        )}

        <ShoppingSheets
          controls={controls} panel={panel} error={error} text={text} setText={set}
          name={name} rename={rename} row={row} group={group} pendingDeleteGroup={pendingDeleteGroup}
          viewingGroup={viewingGroup} product={product} parcels={parcels} promos={promos}
          offersLoading={offersLoading} offline={offline} offersReason={offersReason} retryOffers={retryOffers}
          changeCurrency={changeCurrency} process={process} close={close} show={show}
          compareProduct={compareProduct} compareInitial={compareInitial}
          editGroup={editGroup} requestDeleteGroup={requestDeleteGroup} inspectGroup={inspectGroup}
          startCook={(group, scale) => { close(); setCooking({ group, scale }); }}
          open={openPanel} notify={notify} exitStore={() => toggle(false)}
        />

        {cookingGroup && (
          <Suspense fallback={<Skeleton kind="shopping" immediate />}>
            <CookModeView
              group={cookingGroup} scale={cooking?.scale} vault={vault}
              onSaveNote={async (note) => {
                const prev = cookingGroup.notes ? `${cookingGroup.notes}\n` : '';
                const updated: ShoppingGroup = { ...cookingGroup, notes: `${prev}${note}`.trim() };
                await save({ groups: groups.map((g) => (g.id === updated.id ? updated : g)) });
                notify('Nota guardada en la receta');
              }}
              onExit={() => setCooking(undefined)}
            />
          </Suspense>
        )}
      </section>
    </CurrencyContext.Provider>
  );
}
