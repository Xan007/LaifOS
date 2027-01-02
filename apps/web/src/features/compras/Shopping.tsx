import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { ChevronDown, Flame, Inbox, X } from 'lucide-react';
import { Skeleton } from '../../components/ui/Skeleton';
import { useDelayedLoading } from '../../components/ui/hooks/useDelayedLoading';
import { AnimatePresence, motion } from 'motion/react';
import {
  applyCookCompletion, createGroupFromItems, findPrice, priceBookSchema,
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
import { useSmartWakeLock } from '../training/hooks/useSmartWakeLock';
import { Switcher } from './Controls';
import { Groups } from './Groups';
import { PlanPurchases, type PurchaseLinks } from './PlanPurchases';
import { ShoppingList } from './ShoppingList';
import { ShoppingAiNudge } from './ShoppingAiNudge';
import { ShoppingSheets } from './ShoppingSheets';
import { Universal } from './Universal';
import { displayDay, groupPromos } from './presentation';
import { clearActiveShoppingScratchpad, writeStoreScratchpad } from './shoppingScratchpad';
import { today } from './market';
import './shopping.css';

const CookModeView = lazy(() =>
  import('./cook/CookModeView').then((m) => ({ default: m.CookModeView })),
);

export function Shopping({ vault, plans, openPlan }: { vault?: Vault } & PurchaseLinks) {
  const {
    data, save, prefs, changeCurrency, error, parcels,
    offers, offersLoading, offline, offersReason, retryOffers, process,
    liveUpdateNotice, clearLiveUpdateNotice, activeCookSession, clearActiveCookSession,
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
  const [cooking, setCooking] = useState<{
    group: ShoppingGroup;
    scale?: number;
    initialStage?: 'mise' | 'done' | number;
    initialTimers?: typeof activeCookSession extends infer S ? (S extends { timers: infer T } ? T : never) : never;
    initialCompletedStepIds?: string[];
    initialMessages?: typeof activeCookSession extends infer S ? (S extends { coachMessages: infer M } ? M : never) : never;
  }>();
  const cookingGroup = cooking
    ? (data?.groups.find((g) => g.id === cooking.group.id) ?? cooking.group)
    : undefined;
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

  // Keep screen awake & E2EE Split-Lock scratchpad synced while actively shopping in Store Mode
  useSmartWakeLock({ autoWake: store && !cookingGroup, manualLock: false, backgroundAlertAtMs: null });
  useEffect(() => {
    if (!store || cookingGroup || !data) return;
    writeStoreScratchpad(data.list, data.book);
  }, [store, cookingGroup, data]);

  useEffect(() => {
    if (!liveUpdateNotice) return;
    notify(liveUpdateNotice);
    clearLiveUpdateNotice();
  }, [liveUpdateNotice, clearLiveUpdateNotice]);

  const fx = useExchange(prefs.currency, panel === 'Moneda');
  const showInitialSkeleton = useDelayedLoading(!data && !error, { showDelayMs: 120, minDisplayMs: 180 });
  const pendingCount = parcels.reduce((n, p) => n + p.payload.items.length, 0);
  const activeOffers = groupPromos(offers, today()).filter((p) => p.active).length;
  const cartCount = data ? data.list.items.filter((x) => x.inCart).length : 0;
  const itemCount = data ? data.list.items.length : 0;

  const handleToggleStore = (v: boolean) => {
    toggle(v);
    if (v) {
      setViewTab('list');
      setSelecting(false);
      setSelectedIds([]);
      if (data) writeStoreScratchpad(data.list, data.book);
    } else {
      clearActiveShoppingScratchpad();
    }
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
              format={(x) => (x === 'list' ? 'Lista' : <span>Cocina<span className="hidden sm:inline"> y grupos</span></span>)}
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

        {!store && viewTab === 'list' && plans && (
          <PlanPurchases {...controls} plans={plans} openPlan={openPlan} />
        )}

        {!store && activeCookSession && !cookingGroup && (
          <motion.div
            className="cook-live-banner-row"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={timing.quick}
          >
            <button
              type="button"
              className="inbox-pill-banner"
              onClick={() => {
                const linked = activeCookSession.groupId
                  ? groups.find((g) => g.id === activeCookSession.groupId)
                  : undefined;
                const targetGroup: ShoppingGroup = linked ?? {
                  id: activeCookSession.groupId ?? activeCookSession.id,
                  name: activeCookSession.recipeName,
                  kind: 'recipe',
                  tracks: activeCookSession.tracks,
                  items: activeCookSession.adHocItems ?? [],
                  steps: activeCookSession.adHocSteps ?? [],
                };
                const stepIdx = activeCookSession.activeStepId
                  ? (targetGroup.steps ?? []).findIndex((s) => s.id === activeCookSession.activeStepId)
                  : -1;
                setCooking({
                  group: targetGroup,
                  scale: activeCookSession.scale,
                  initialStage: stepIdx >= 0 ? stepIdx : 0,
                  initialTimers: activeCookSession.timers,
                  initialCompletedStepIds: activeCookSession.completedStepIds,
                  initialMessages: activeCookSession.coachMessages,
                });
              }}
            >
              <Flame size={15} />
              <span>
                Cocina en vivo: {activeCookSession.recipeName}
                {activeCookSession.timers.length > 0 ? ` (${activeCookSession.timers.length} en marcha)` : ''}
              </span>
              <span className="inbox-pill-cta">Abrir</span>
            </button>
            <button
              type="button"
              className="cook-live-banner-close"
              aria-label="Cerrar sesión de cocina en vivo"
              title="Terminar sesión"
              onClick={() => void clearActiveCookSession()}
            >
              <X size={15} />
            </button>
          </motion.div>
        )}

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

        {!store && viewTab === 'list' && pendingCount > 0 && (
          <motion.button
            type="button"
            className="inbox-pill-banner"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={timing.quick}
            onClick={() => openPanel('Buzón de Gemini')}
          >
            <Inbox size={15} />
            <span>
              {pendingCount === 1
                ? 'Llegó 1 sugerencia al buzón'
                : `Llegaron ${pendingCount} sugerencias al buzón`}
            </span>
            <span className="inbox-pill-cta">Revisar</span>
          </motion.button>
        )}

        {!selecting && (store || viewTab === 'list') && (
          <ShoppingAiNudge {...controls} store={store} notify={notify} />
        )}

        {!store && viewTab === 'list' && !!list.history?.length && (
          <details>
            <summary>
              Compras anteriores
              <ChevronDown size={15} aria-hidden />
            </summary>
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
          open={openPanel} notify={notify} exitStore={() => { clearActiveShoppingScratchpad(); toggle(false); }}
        />

        {cookingGroup && (
          <Suspense fallback={<Skeleton kind="shopping" />}>
            <CookModeView
              group={cookingGroup}
              book={book}
              scale={cooking?.scale}
              initialStage={cooking?.initialStage}
              initialTimers={cooking?.initialTimers}
              initialCompletedStepIds={cooking?.initialCompletedStepIds}
              initialMessages={cooking?.initialMessages}
              vault={vault}
              onFinishCook={async (payload) => {
                const { updatedGroup } = applyCookCompletion(cookingGroup, payload);
                await save({ groups: groups.map((g) => (g.id === updatedGroup.id ? updatedGroup : g)) });
                if (payload.acceptStepIds.length) notify('Tiempos actualizados en la receta');
                else if (payload.note) notify('Nota guardada en la receta');
              }}
              onSaveNote={async (note) => {
                const prev = cookingGroup.notes ? `${cookingGroup.notes}\n` : '';
                const updated: ShoppingGroup = { ...cookingGroup, notes: `${prev}${note}`.trim() };
                await save({ groups: groups.map((g) => (g.id === updated.id ? updated : g)) });
                notify('Nota guardada en la receta');
              }}
              onSessionEnded={() => { void clearActiveCookSession(); }}
              onExit={() => setCooking(undefined)}
            />
          </Suspense>
        )}
      </section>
    </CurrencyContext.Provider>
  );
}
