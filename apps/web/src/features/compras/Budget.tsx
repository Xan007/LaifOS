import { useState } from 'react';
import { motion, AnimatePresence, useReducedMotion } from 'motion/react';
import { Menu } from '@base-ui/react/menu';
import { useBackHandler } from '../../lib/navigation-history';
import { Coins, Ellipsis, Tags, BookOpen, Layers, Inbox, Camera, ShoppingBasket, Check, Pencil } from 'lucide-react';
import { computeShoppingSummary } from '@laifos/core';
import { springs, easings } from '../../lib/motion';
import { Button, Input } from './Controls';
import { useCurrency } from './currency';
import { type Controls } from './types';

export function AnimatedCop({ value }: { value: number }) {
  const { money } = useCurrency();
  const reduced = useReducedMotion();
  return (
    <strong className="rolling" aria-label={money(value)}>
      {[...money(value)].map((digit, i, all) => (
        <span key={all.length - i} aria-hidden>
          <AnimatePresence initial={false}>
            <motion.span
              key={digit}
              initial={{ y: '70%', opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: '-70%', opacity: 0 }}
              transition={{ duration: reduced ? 0 : 0.26, ease: easings.out }}
            >
              {digit}
            </motion.span>
          </AnimatePresence>
        </span>
      ))}
    </strong>
  );
}
function ShoppingMenu({ open, count, offers }: { open: (name: string) => void; count: number; offers: number }) {
  const { code: currency } = useCurrency();
  const [shown, show] = useState(false);
  useBackHandler(shown, () => show(false));
  return (
    <Menu.Root modal={false} open={shown} onOpenChange={show}>
      <Menu.Trigger
        className="more"
        aria-label="Más opciones de compras"
        title={count ? 'Hay productos pendientes en Gemini' : 'Grupos, precios y ofertas'}
      >
        <Ellipsis size={21} />
        {!!count && <i aria-hidden />}
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Positioner className="z-50" align="end" sideOffset={5}>
          <Menu.Popup className="shopping-menu">
            {!!count && (
              <Menu.Item onClick={() => open('Buzón de Gemini')}>
                <Inbox size={17} />
                Gemini <span>{count}</span>
              </Menu.Item>
            )}
            <Menu.Item onClick={() => open('Grupos')}>
              <Layers size={17} />
              Grupos
            </Menu.Item>
            <Menu.Item onClick={() => open('Libro de precios')}>
              <BookOpen size={17} />
              Libro de precios
            </Menu.Item>
            <Menu.Item onClick={() => open('Ofertas')}>
              <Tags size={17} />
              Ofertas{!!offers && <span>{offers} hoy</span>}
            </Menu.Item>
            <Menu.Item onClick={() => open('Moneda')}>
              <Coins size={17} />
              Moneda<span>{currency}</span>
            </Menu.Item>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
export function Budget({
  data: { list },
  save,
  store,
  toggle,
  open,
  count,
  offers,
}: Controls & {
  store: boolean;
  toggle: (v: boolean) => void;
  open: (s: string) => void;
  count: number;
  offers: number;
}) {
  const fx = useCurrency();
  const { money } = fx;
  const [editing, edit] = useState<typeof fx>();
  const { items, budgetCop } = list,
    s = computeShoppingSummary(items, budgetCop);
  const total = store ? s.inCartTotalCop : s.estimatedTotalCop;
  const left = budgetCop == null ? undefined : budgetCop - total;
  const fraction = (n: number) => (budgetCop == null ? 0 : Math.min(1, n / (budgetCop || 1)));
  return (
    <div className="market-top">
      <div className="budget-main">
        <div className="amount" aria-live="polite">
          <small>{store ? 'En carrito' : 'Estimado'}</small>
          <div>
            <AnimatedCop value={total} />
            {editing ? (
              <Input
                autoFocus
                aria-label={'Tope en ' + editing.code}
                placeholder={editing.code}
                inputMode="decimal"
                maxLength={16}
                defaultValue={editing.input(budgetCop)}
                onChange={(e) => e.target.setCustomValidity('')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                  if (e.key === 'Escape') edit(undefined);
                }}
                onBlur={(e) => {
                  const v = editing.parse(e.target.value, budgetCop);
                  if (v == null && e.target.value.trim()) {
                    e.target.setCustomValidity('Revisa el importe en ' + editing.code);
                    e.target.reportValidity();
                    return;
                  }
                  edit(undefined);
                  void save({ list: { ...list, budgetCop: v } });
                }}
              />
            ) : (
              <Button aria-label="Editar tope" onClick={() => edit(fx)}>
                {budgetCop == null ? 'Fijar tope' : 'de ' + money(budgetCop)}
                <Pencil size={11} />
              </Button>
            )}
          </div>
        </div>
        <div className="balance">
          {left != null && (
            <span className={left < 0 ? 'avoid' : ''}>
              {left < 0 ? 'Te pasas por ' : 'Quedan '}
              {money(Math.abs(left))}
            </span>
          )}
          {!!s.unpricedCount && <small>{s.unpricedCount} sin precio</small>}
        </div>
      </div>
      <div className="access">
        {store ? (
          <Button title="Escanear etiqueta" aria-label="Cámara" onClick={() => open('Cámara')}>
            <Camera size={19} />
          </Button>
        ) : (
          <ShoppingMenu open={open} offers={offers} count={count} />
        )}
        <Button className="store-mode" aria-pressed={store} onClick={() => toggle(!store)}>
          {store ? <Check size={16} /> : <ShoppingBasket size={16} />}En tienda
        </Button>
      </div>
      <motion.div className={'track ' + (left != null && left < 0 ? 'exceeded' : '')} aria-hidden>
        <motion.div
          className="forecast"
          animate={{ scaleX: fraction(s.estimatedTotalCop) }}
          transition={springs.snappy}
        />
        <motion.div className="paid" animate={{ scaleX: fraction(s.inCartTotalCop) }} transition={springs.snappy} />
        <motion.span
          key={items.length}
          initial={{ opacity: 0.14 }}
          animate={{ opacity: 0 }}
          transition={{ duration: 0.26 }}
        />
      </motion.div>
    </div>
  );
}
