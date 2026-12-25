import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeftRight, Check } from 'lucide-react';
import type { PriceBookEntry, ShoppingItem, ShoppingPreferences } from '@laifos/core';
import { SPRING_GENTLE, timing } from '../../lib/motion';
import { playCheckSoft, triggerHaptic } from '../../lib/sound-haptics';
import { TactileCheck } from '../../components/ui/TactileCheck';
import { Button } from './Controls';
import { InlinePrice } from './InlinePrice';
import { useCurrency } from './currency';
import { measure } from './presentation';

export function ShoppingRow({
  x,
  book,
  prefs,
  fresh,
  delay,
  selecting,
  selected,
  priceOpen,
  onToggleMark,
  onEdit,
  onTogglePrice,
  onConfirmPrice,
  onSwap,
}: {
  x: ShoppingItem;
  book: PriceBookEntry[];
  prefs: ShoppingPreferences;
  fresh: boolean;
  delay: number;
  selecting: boolean;
  selected: boolean;
  priceOpen: boolean;
  onToggleMark: () => void;
  onEdit: () => void;
  onTogglePrice: () => void;
  onConfirmPrice: (value: number) => void;
  onSwap: () => void;
}) {
  const { money } = useCurrency();
  const verdict = prefs.careAboutSodium && x.nutrition?.healthVerdict;
  const alert = verdict === 'avoid' ? 'Alto en sodio' : verdict === 'watch' && prefs.strictSodium ? 'Revisar' : '';
  const checked = selecting ? selected : x.inCart;
  const amount = x.confirmedPriceCop ?? x.estimatedPriceCop;
  const isStorePrice = x.priceSource === 'store' && amount != null;
  const isWebPrice = !isStorePrice && amount != null;
  const hasDiscount = x.listPriceCop != null && amount != null && x.listPriceCop > amount;

  return (
    <motion.div
      className="line grocery"
      layout="position"
      initial={fresh ? { opacity: 0, y: 6 } : false}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...timing.quick, delay, layout: SPRING_GENTLE }}
    >
      <Button
        className="mark"
        aria-label={selecting ? 'Seleccionar ' + x.name : x.name}
        aria-pressed={checked}
        onClick={() => {
          if (!checked) {
            playCheckSoft();
            triggerHaptic('light');
          }
          onToggleMark();
        }}
      >
        <TactileCheck checked={checked} size={18} />
      </Button>
      {(x.imageThumbUrl || x.imageUrl) && (
        <img
          src={x.imageThumbUrl ?? x.imageUrl}
          alt=""
          className="row-thumb"
          loading="lazy"
          decoding="async"
        />
      )}
      <motion.div
        className="description"
        animate={{ opacity: !selecting && checked ? 0.62 : 1 }}
        transition={timing.quick}
      >
        <Button className="item" onClick={selecting ? onToggleMark : onEdit}>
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
            <motion.i
              initial={false}
              animate={{ scaleX: !selecting && checked ? 1 : 0 }}
              transition={timing.quick}
            />
          </span>
          <span className="meta">
            <span>{measure(x, book)}</span>
            {x.plu && <span>PLU {x.plu}</span>}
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

      <Button
        className={'price ' + (isStorePrice ? 'is-store' : isWebPrice ? 'is-web' : 'is-none')}
        title={isStorePrice ? 'Precio confirmado en tienda' : 'Confirmar o editar precio'}
        aria-expanded={priceOpen}
        onClick={onTogglePrice}
      >
        {hasDiscount && <s className="price-list">{money(x.listPriceCop)}</s>}
        <span className="price-main">
          {isWebPrice && '~'}
          {money(amount)}
        </span>
        {amount != null && (
          <span className="price-tag">
            {isStorePrice ? (
              <>
                <Check size={10} strokeWidth={2.6} />
                Tienda
              </>
            ) : (
              'Web'
            )}
          </span>
        )}
      </Button>

      <AnimatePresence>
        {priceOpen && (
          <InlinePrice
            name={x.name}
            amount={amount}
            priceSource={x.priceSource}
            close={onTogglePrice}
            save={onConfirmPrice}
          />
        )}
      </AnimatePresence>

      {prefs.careAboutSodium && x.lowSodiumSwap && !selecting && (
        <Button className="swap" onClick={onSwap}>
          <ArrowLeftRight size={14} />
          Cambiar por {x.lowSodiumSwap}
        </Button>
      )}
    </motion.div>
  );
}
