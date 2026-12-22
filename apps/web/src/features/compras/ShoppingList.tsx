import { useState, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ArrowLeftRight, ChevronDown, Bookmark } from 'lucide-react';
import { aisles, computeShoppingSummary, updateBook, type ShoppingItem } from '@laifos/core';
import { timing } from '../../lib/motion';
import { useBackHandler } from '../../lib/navigation-history';
import { Button } from './Controls';
import { InlinePrice } from './InlinePrice';
import { useCurrency } from './currency';
import { labels, type Controls } from './types';
import { measure } from './presentation';

const slide = { type: 'spring', stiffness: 420, damping: 34 } as const;
export function ShoppingList({
  data: { list, book },
  save,
  prefs,
  store,
  edit,
  open,
}: Controls & {
  store: boolean;
  edit: (x: ShoppingItem) => void;
  open: (name: string) => void;
}) {
  const fx = useCurrency();
  const { money } = fx;
  const [expanded, expand] = useState(true),
    [priceId, focus] = useState('');
  const { items, budgetCop } = list;
  const previous = useRef(new Set(items.map((x) => x.id)));
  useEffect(() => {
    previous.current = new Set(items.map((x) => x.id));
  }, [items]);
  const reduced = useReducedMotion();
  const s = computeShoppingSummary(items, budgetCop);
  useBackHandler(!!priceId, () => focus(''));
  const pending = items.filter((x) => !x.inCart),
    cart = items.filter((x) => x.inCart);
  const grouped = store || (!prefs.simpleList && items.length > 5);
  function change(row: ShoppingItem, patch: Partial<ShoppingItem>, next = book) {
    return save({
      list: { ...list, items: items.map((i) => (i.id === row.id ? { ...i, ...patch } : i)) },
      book: next,
    });
  }
  async function confirmPrice(row: ShoppingItem, price: number) {
    const { entry, book: next } = updateBook(book, row, price, 'store');
    if (await change(row, { priceBookId: entry.id, confirmedPriceCop: price, priceSource: 'store' }, next)) focus('');
  }
  let index = 0;
  function renderRow(x: ShoppingItem) {
    const verdict = prefs.careAboutSodium && x.nutrition?.healthVerdict;
    const alert = verdict === 'avoid' ? 'Alto en sodio' : verdict === 'watch' && prefs.strictSodium ? 'Revisar' : '';
    const fresh = !previous.current.has(x.id);
    const delay = fresh ? Math.min(index++, 12) * 0.025 : 0;
    const checked = x.inCart;
    const amount = x.confirmedPriceCop ?? x.estimatedPriceCop;
    return (
      <motion.div
        className="line grocery"
        key={x.id}
        layout="position"
        initial={fresh ? { opacity: 0, y: 6 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ ...timing.quick, delay, layout: slide }}
      >
        <Button
          className="mark"
          aria-label={x.name}
          aria-pressed={checked}
          onClick={() => {
            if (!checked) expand(true);
            void change(x, { inCart: !checked });
          }}
        >
          <motion.span
            initial={false}
            animate={{ scale: checked && !reduced ? [0.92, 1.06, 1] : 1 }}
            transition={{ duration: 0.26 }}
          >
            <svg viewBox="0 0 20 20" width="18" height="18" fill="none">
              <motion.path
                d="M4 10l4 4 8-9"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={false}
                animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
                transition={reduced ? { duration: 0 } : timing.reveal}
              />
            </svg>
          </motion.span>
        </Button>
        <motion.div className="description" animate={{ opacity: checked ? 0.62 : 1 }} transition={timing.quick}>
          <Button className="item" onClick={() => edit(x)}>
            <span className="product-name">
              <AnimatePresence initial={false}>
                <motion.span
                  key={x.name}
                  initial={{ x: -5, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: 5, opacity: 0 }}
                  transition={timing.quick}
                >
                  {x.name}
                </motion.span>
              </AnimatePresence>
              <motion.i initial={false} animate={{ scaleX: checked ? 1 : 0 }} transition={timing.quick} />
            </span>
            <span className="meta">
              {measure(x, book)}
              <AnimatePresence>
                {alert && (
                  <motion.span className="sodium avoid" exit={{ opacity: 0 }}>
                    {alert}
                  </motion.span>
                )}
              </AnimatePresence>
            </span>
          </Button>
          {x.note && <small>{x.note}</small>}
        </motion.div>
        {priceId === x.id ? (
          <InlinePrice amount={amount} close={() => focus('')} save={(value) => void confirmPrice(x, value)} />
        ) : (
          <Button
            className="price"
            title="Editar precio de tienda"
            onClick={() => {
              focus(x.id);
            }}
          >
            {x.priceSource === 'web' && amount != null && <small>~</small>}
            {money(amount)}
          </Button>
        )}
        {prefs.careAboutSodium && x.lowSodiumSwap && (
          <Button
            className="swap"
            onClick={() =>
              change(x, {
                name: x.lowSodiumSwap,
                lowSodiumSwap: undefined,
                priceBookId: undefined,
                ean: undefined,
                confirmedPriceCop: undefined,
                estimatedPriceCop: undefined,
                priceSource: 'none',
                nutrition: undefined,
                inCart: false,
              })
            }
          >
            <ArrowLeftRight size={14} />
            Cambiar por {x.lowSodiumSwap}
          </Button>
        )}
      </motion.div>
    );
  }
  const rows = grouped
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
    : pending.map(renderRow);
  return (
    <div className={store ? 'in-store' : ''}>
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
      {!!cart.length && (
        <div className="checkout">
          <Button onClick={() => open('Guardar como grupo')}>
            <Bookmark size={15} />
            Guardar como grupo
          </Button>
          {store ? (
            createPortal(
              <div className="market checkout-fixed">
                <Button variant="primary" onClick={() => open('Finalizar compra')}>
                  Finalizar compra <span>{money(s.inCartTotalCop)}</span>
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
