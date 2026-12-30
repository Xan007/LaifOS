import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'motion/react';
import { ChevronDown, Bookmark, ChefHat } from 'lucide-react';
import {
  aisles,
  computeShoppingSummary,
  isPackageWeightUnit,
  upsertPriceBookFromItem,
  type ShoppingGroup,
  type ShoppingItem,
} from '@laifos/core';
import { useBackHandler } from '../../lib/navigation-history';
import { Button } from './Controls';
import { ShoppingRow } from './ShoppingRow';
import { useCurrency } from './currency';
import { labels, type Controls } from './types';

export function ShoppingList({
  data: { list, book, groups },
  save,
  prefs,
  store,
  selecting,
  selectedIds,
  toggleSelect,
  cancelSelect,
  groupSelected,
  edit,
  onDeleteItem,
  open,
  openRecipeSteps,
}: Controls & {
  store: boolean;
  selecting: boolean;
  selectedIds: string[];
  toggleSelect: (id: string) => void;
  cancelSelect: () => void;
  groupSelected: () => void;
  edit: (x: ShoppingItem) => void;
  onDeleteItem: (x: ShoppingItem) => void;
  open: (name: string) => void;
  openRecipeSteps: (g: ShoppingGroup) => void;
}) {
  const { money } = useCurrency();
  const [expanded, expand] = useState(true);
  const [priceId, focus] = useState('');
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const [settlingIds, setSettlingIds] = useState<string[]>([]);
  const settleTimers = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const { items, budgetCop } = list;
  const previous = useRef(new Set(items.map((x) => x.id)));
  useEffect(() => {
    previous.current = new Set(items.map((x) => x.id));
  }, [items]);
  useEffect(
    () => () => {
      for (const t of settleTimers.current.values()) clearTimeout(t);
      settleTimers.current.clear();
    },
    [],
  );
  const s = computeShoppingSummary(items, budgetCop);
  useBackHandler(!!priceId, () => focus(''));
  const pending = items.filter((x) => !x.inCart);
  const cart = items.filter((x) => x.inCart);
  const groupedByAisle = store || (!prefs.simpleList && items.length > 5);

  function toggleMarkWithBreath(x: ShoppingItem) {
    if (selecting) {
      toggleSelect(x.id);
      return;
    }
    const existingTimer = settleTimers.current.get(x.id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      settleTimers.current.delete(x.id);
      setSettlingIds((prev) => prev.filter((id) => id !== x.id));
    }
    if (x.inCart) {
      void change(x, { inCart: false });
      return;
    }
    // Brief visual settle so the user sees the tactile check + strike before the row glides to cart
    setSettlingIds((prev) => (prev.includes(x.id) ? prev : [...prev, x.id]));
    const timer = setTimeout(() => {
      settleTimers.current.delete(x.id);
      setSettlingIds((prev) => prev.filter((id) => id !== x.id));
      expand(true);
      void change(x, { inCart: true });
    }, 300);
    settleTimers.current.set(x.id, timer);
  }

  function change(row: ShoppingItem, patch: Partial<ShoppingItem>, next = book) {
    return save({
      list: { ...list, items: items.map((i) => (i.id === row.id ? { ...i, ...patch } : i)) },
      book: next,
    });
  }

  async function confirmPrice(row: ShoppingItem, price: number) {
    const convertingWeightToPack = isPackageWeightUnit(row.unit) && row.quantity > 0;
    const inferredPackageSize =
      convertingWeightToPack && row.packageSize == null ? row.quantity : row.packageSize;
    const { entry, book: next } = upsertPriceBookFromItem(
      book,
      { ...row, packageSize: inferredPackageSize },
      { source: 'store', priceCop: price },
    );
    const linkedPackSize = entry?.packageSize ?? inferredPackageSize;
    const nextPackPatch =
      convertingWeightToPack && entry?.id && linkedPackSize
        ? {
            unit: 'paq' as const,
            quantity: Math.max(1, Math.ceil(row.quantity / linkedPackSize)),
            packageSize: linkedPackSize,
          }
        : { packageSize: inferredPackageSize };
    if (
      await change(
        row,
        {
          priceBookId: entry?.id ?? row.priceBookId,
          ...nextPackPatch,
          confirmedPriceCop: price,
          estimatedPriceCop: price,
          priceSource: 'store',
        },
        next,
      )
    ) {
      focus('');
    }
  }

  let index = 0;
  let renderedRowCount = 0;
  function renderRow(x: ShoppingItem) {
    const fresh = !previous.current.has(x.id);
    const delay = fresh ? Math.min(index++, 12) * 0.025 : 0;
    const isFirstPending = !x.inCart && renderedRowCount === 0;
    if (!x.inCart) renderedRowCount += 1;
    const visuallyChecked = x.inCart || settlingIds.includes(x.id);
    return (
      <ShoppingRow
        key={x.id}
        x={x}
        book={book}
        prefs={prefs}
        store={store}
        fresh={fresh}
        delay={delay}
        showSwipeHint={isFirstPending}
        visuallyChecked={visuallyChecked}
        selecting={selecting}
        selected={selectedIds.includes(x.id)}
        priceOpen={priceId === x.id}
        onToggleMark={() => toggleMarkWithBreath(x)}
        onEdit={() => edit(x)}
        onDelete={() => onDeleteItem(x)}
        onTogglePrice={() => focus(priceId === x.id ? '' : x.id)}
        onConfirmPrice={(value) => void confirmPrice(x, value)}
        onSwap={() =>
          void change(x, {
            name: x.lowSodiumSwap,
            lowSodiumSwap: undefined,
            priceBookId: undefined,
            ean: undefined,
            plu: undefined,
            confirmedPriceCop: undefined,
            estimatedPriceCop: undefined,
            listPriceCop: undefined,
            priceSource: 'none',
            nutrition: undefined,
            inCart: false,
          })
        }
      />
    );
  }

  function renderPlanRows() {
    const groupBuckets = new Map<string, { label: string; group?: ShoppingGroup; items: ShoppingItem[] }>();
    const ungrouped: ShoppingItem[] = [];
    for (const x of pending) {
      const gid = x.groupId ?? x.sourceGroupId;
      const gname = x.groupName ?? x.recipeTag;
      if (gname) {
        const key = gid ?? gname.toLowerCase();
        const bucket = groupBuckets.get(key) ?? {
          label: gname,
          group: groups.find((g) => (gid && g.id === gid) || g.name.toLowerCase() === gname.toLowerCase()),
          items: [],
        };
        bucket.items.push(x);
        groupBuckets.set(key, bucket);
      } else {
        ungrouped.push(x);
      }
    }

    const out: React.ReactNode[] = [];
    for (const [key, bucket] of groupBuckets.entries()) {
      if (bucket.items.length < 2 && !bucket.group?.steps?.length) {
        ungrouped.push(...bucket.items);
        continue;
      }
      const collapsed = collapsedGroups.includes(key);
      out.push(
        <div key={'grp-' + key} className="list-group-header">
          <Button
            className="list-group-toggle"
            aria-expanded={!collapsed}
            onClick={() =>
              setCollapsedGroups((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]))
            }
          >
            <ChevronDown size={14} />
            <span>{bucket.label}</span>
            <small>{bucket.items.length === 1 ? '1 producto' : `${bucket.items.length} productos`}</small>
          </Button>
          {bucket.group && !!bucket.group.steps?.length && (
            <Button className="list-group-steps" onClick={() => openRecipeSteps(bucket.group!)}>
              <ChefHat size={13} />
              Paso a paso
            </Button>
          )}
        </div>,
      );
      if (!collapsed) out.push(...bucket.items.map(renderRow));
    }

    if (ungrouped.length) {
      const hasRenderedRecipeGroups = out.length > 0;
      if (groupedByAisle) {
        out.push(
          ...aisles.options.flatMap((a) => {
            const subset = ungrouped.filter((x) => x.aisle === a);
            return subset.length
              ? [
                  <motion.h3 layout="position" key={'aisle-' + a} className="aisle">
                    {labels[a]}
                  </motion.h3>,
                  ...subset.map(renderRow),
                ]
              : [];
          }),
        );
      } else {
        if (hasRenderedRecipeGroups) {
          out.push(
            <motion.h3 layout="position" key="aisle-other-loose" className="aisle">
              Lista general
            </motion.h3>,
          );
        }
        out.push(...ungrouped.map(renderRow));
      }
    }
    return out;
  }

  const rows = store
    ? aisles.options.flatMap((a) => {
        const subset = pending.filter((x) => x.aisle === a);
        return subset.length
          ? [
              <motion.h3 layout="position" key={'aisle-' + a} className="aisle">
                {labels[a]}
              </motion.h3>,
              ...subset.map(renderRow),
            ]
          : [];
      })
    : renderPlanRows();

  return (
    <div className={store ? 'in-store' : ''}>
      {selecting && (
        <div className="select-bar">
          <span>
            {selectedIds.length === 0
              ? 'Toca los productos para agrupar'
              : selectedIds.length === 1
                ? '1 producto elegido'
                : `${selectedIds.length} productos elegidos`}
          </span>
          <div className="bar">
            <Button onClick={cancelSelect}>Cancelar</Button>
            <Button variant="primary" disabled={!selectedIds.length} onClick={groupSelected}>
              Agrupar ({selectedIds.length})
            </Button>
          </div>
        </div>
      )}

      {!items.length && (
        <p className="empty-list">
          {store ? 'Tu lista está vacía.' : 'Escribe un producto y pulsa Enter para empezar.'}
        </p>
      )}
      {[
        ...rows,
        ...(cart.length
          ? [
              <motion.div layout="position" key="cart" className="cart-heading">
                <Button onClick={() => expand(!expanded)} aria-expanded={expanded}>
                  <ChevronDown size={15} />
                  En carrito ({cart.length})
                </Button>
                <span>{money(s.inCartTotalCop)}</span>
              </motion.div>,
            ]
          : []),
        ...(expanded ? cart.map(renderRow) : []),
      ]}
      {!store && !selecting && !!items.length && !cart.length && (
        <div className="checkout">
          <Button onClick={() => open('Guardar lista como grupo')}>
            <Bookmark size={15} />
            Guardar lista como grupo o receta
          </Button>
        </div>
      )}
      {!!cart.length && !selecting && (
        <div className="checkout">
          <Button onClick={() => open('Guardar como grupo')}>
            <Bookmark size={15} />
            Guardar como grupo
          </Button>
          {store ? (
            createPortal(
              <div className="market checkout-fixed">
                <div className="checkout-progress-track" aria-hidden="true">
                  <motion.div
                    className="checkout-progress-fill"
                    animate={{ scaleX: items.length ? cart.length / items.length : 0 }}
                    transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                  />
                </div>
                <Button variant="primary" onClick={() => open('Finalizar compra')}>
                  <span>{pending.length === 0 ? 'Todo en el carrito — Finalizar' : 'Finalizar compra'}</span>
                  <span>
                    {cart.some((x) => x.confirmedPriceCop == null && x.estimatedPriceCop == null) && 'Subtotal '}
                    {money(s.inCartTotalCop)}
                  </span>
                </Button>
              </div>,
              document.body,
            )
          ) : (
            <Button variant="primary" onClick={() => open('Finalizar compra')}>
              Finalizar compra
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
