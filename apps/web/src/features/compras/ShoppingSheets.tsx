import { lazy, Suspense } from 'react';
import { Skeleton } from '../../components/ui/Skeleton';
import { AnimatePresence, motion } from 'motion/react';
import {
  computeShoppingSummary,
  finalizeShoppingTrip,
  type PriceBookEntry,
  type ShoppingGroup,
  type ShoppingItem,
} from '@laifos/core';
import { BottomSheet } from '../../components/ui/BottomSheet';
import { springs } from '../../lib/motion';
import { Button, Input } from './Controls';
import { CurrencyPanel } from './CurrencyPanel';
import { Groups, GroupEditor } from './Groups';
import { RecipeDetail } from './RecipeDetail';
import { Catalog } from './Catalog';
import { Offers, Inbox } from './Panels';
import { Recipe } from './Recipe';
import { ProductQuickSheet } from './Product';
import { Scanner } from './Scanner';
import { useCurrency } from './currency';
import type { Controls, Parcel } from './types';
import type { groupPromos } from './presentation';

const CompareSheet = lazy(() =>
  import('./CompareSheet').then((m) => ({ default: m.CompareSheet })),
);

export function ShoppingSheets({
  controls,
  panel,
  error,
  text,
  setText,
  name,
  rename,
  row,
  group,
  viewingGroup,
  product,
  parcels,
  promos,
  offersLoading,
  offline,
  offersReason,
  retryOffers,
  changeCurrency,
  process,
  close,
  show,
  compareProduct,
  compareInitial,
  editGroup,
  inspectGroup,
  startCook,
  open,
  chooseGroup,
  notify,
  exitStore,
}: {
  controls: Controls;
  panel: string;
  error: string;
  text: string;
  setText: (s: string) => void;
  name: string;
  rename: (s: string) => void;
  row?: ShoppingItem;
  group?: ShoppingGroup;
  viewingGroup?: { group: ShoppingGroup; tab: 'ingredients' | 'steps' };
  product?: PriceBookEntry;
  parcels: Parcel[];
  promos: ReturnType<typeof groupPromos>;
  offersLoading: boolean;
  offline: boolean;
  offersReason: string;
  retryOffers: () => void;
  changeCurrency: (c: NonNullable<Controls['prefs']['currency']>) => Promise<void>;
  process: (p: Parcel, apply: boolean) => Promise<boolean | undefined>;
  close: () => void;
  show: (p: PriceBookEntry) => void;
  compareProduct: (p: PriceBookEntry) => void;
  compareInitial?: PriceBookEntry;
  editGroup: (g: ShoppingGroup) => void;
  inspectGroup: (g: ShoppingGroup, tab?: 'ingredients' | 'steps') => void;
  startCook?: (g: ShoppingGroup) => void;
  open: (s: string) => void;
  chooseGroup: (g?: ShoppingGroup) => void;
  notify: (msg: string) => void;
  exitStore: () => void;
}) {
  const { money } = useCurrency();
  const { data, save, prefs } = controls;
  const { list, book, groups } = data;
  const { items } = list;
  const s = computeShoppingSummary(items, list.budgetCop);
  const parcel = parcels[0];
  const savingGroup = panel === 'Guardar como grupo';

  return (
    <AnimatePresence>
      {panel && (
        <BottomSheet title={panel} close={close}>
          <motion.div
            key={panel}
            className="market market-form"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={springs.sheet}
          >
            {error && <p role="alert">{error}</p>}
            {panel === 'Moneda' && (
              <CurrencyPanel
                preferred={prefs.currency}
                save={async (currency) => {
                  await changeCurrency(currency);
                  close();
                }}
              />
            )}
            {(panel === 'Grupos y recetas' || panel === 'Grupos') && (
              <Groups
                {...controls}
                edit={editGroup}
                inspect={inspectGroup}
                loaded={(title) => {
                  notify('Añadido a tu lista: ' + title);
                  close();
                }}
              />
            )}
            {viewingGroup && (
              <RecipeDetail
                {...controls}
                group={viewingGroup.group}
                initialTab={viewingGroup.tab}
                edit={editGroup}
                startCook={startCook}
                loaded={(title) => {
                  notify('Añadido a tu lista: ' + title);
                  close();
                }}
              />
            )}
            {group && (
              <GroupEditor
                {...controls}
                group={group}
                close={() => {
                  chooseGroup(undefined);
                  open('Grupos y recetas');
                }}
              />
            )}
            {(panel === 'Libro de precios' || panel === 'Buscar en Éxito') && (
              <Catalog
                {...controls}
                add={panel === 'Buscar en Éxito'}
                initial={panel === 'Buscar en Éxito' ? text.trim() : undefined}
                show={show}
                close={() => {
                  setText('');
                  close();
                }}
              />
            )}
            {panel === 'Ofertas' && (
              <Offers
                offers={promos}
                items={items}
                loading={offersLoading}
                offline={offline}
                reason={offersReason}
                retry={retryOffers}
              />
            )}
            {panel === 'Buzón de Gemini' && parcel && (
              <Inbox
                parcel={parcel}
                process={async (p, apply) => {
                  const ok = await process(p, apply);
                  if (ok && parcels.length === 1) close();
                }}
              />
            )}
            {panel === 'Receta / IA' && (
              <Recipe
                {...controls}
                initial={text}
                close={() => {
                  setText('');
                  close();
                }}
              />
            )}
            {product && (
              <ProductQuickSheet
                {...controls}
                product={product}
                row={row}
                compare={compareProduct}
                close={close}
              />
            )}
            {panel === 'Cámara' && <Scanner {...controls} show={show} />}
            {panel === 'Comparar productos' && (
              <Suspense fallback={<Skeleton kind="shopping" immediate />}>
                <CompareSheet
                  {...controls}
                  initialA={compareInitial}
                  picked={(title) => {
                    notify('Elegido para tu lista: ' + title);
                    close();
                  }}
                />
              </Suspense>
            )}
            {(panel === 'Finalizar compra' || savingGroup) && (
              <>
                <div className="fields">
                  <p>
                    {s.checkedCount === 1 ? '1 producto' : s.checkedCount + ' productos'} por{' '}
                    <strong>{money(s.inCartTotalCop)}</strong>.
                    {!savingGroup &&
                      items.length > s.checkedCount &&
                      ' Pendientes: ' + (items.length - s.checkedCount) + '.'}
                  </p>
                  <label>
                    {savingGroup ? 'Productos en carrito' : 'Guardar como grupo reutilizable (opcional)'}
                    <Input
                      placeholder="Nombre del grupo"
                      maxLength={160}
                      value={name}
                      onChange={(e) => rename(e.target.value)}
                    />
                  </label>
                  {groups.some((g) => g.name.toLowerCase() === name.trim().toLowerCase()) && (
                    <small>Se actualizará el grupo existente.</small>
                  )}
                </div>
                <Button
                  variant="primary"
                  disabled={savingGroup && !name.trim()}
                  onClick={async () => {
                    const r = finalizeShoppingTrip(list, book, name.trim(), groups);
                    const next = r.group ? [r.group, ...groups.filter((g) => g.id !== r.group?.id)] : groups;
                    if (await save(savingGroup ? { groups: next } : { list: r.list, book: r.book, groups: next })) {
                      close();
                      if (!savingGroup) exitStore();
                      else notify('Grupo guardado');
                    }
                  }}
                >
                  {savingGroup ? 'Guardar grupo' : 'Confirmar compra'}
                </Button>
              </>
            )}
          </motion.div>
        </BottomSheet>
      )}
    </AnimatePresence>
  );
}
