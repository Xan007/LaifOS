import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeftRight, Check } from 'lucide-react';
import type { PriceBookEntry, ShoppingItem, ShoppingPreferences } from '@laifos/core';
import { SPRING_GENTLE, timing } from '../../lib/motion';
import { playCheckSoft, triggerHaptic } from '../../lib/sound-haptics';
import { ProductImage } from '../../components/ui/ProductImage';
import { TactileCheck } from '../../components/ui/TactileCheck';
import { Button } from './Controls';
import { InlinePrice } from './InlinePrice';
import { useCurrency } from './currency';
import { measure } from './presentation';

function cleanNotePreview(raw?: string): string {
  if (!raw) return '';
  const cleaned = raw
    .replace(/\bPLU\s*\d+\b/gi, '')
    .replace(/\s*\|\s*/g, ' — ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned;
}

export function ShoppingRow({
  x,
  book,
  prefs,
  store = false,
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
  store?: boolean;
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
  const isEstimatedPrice = !isStorePrice && amount != null;
  const hasDiscount = x.listPriceCop != null && amount != null && x.listPriceCop > amount;
  const qtyText = measure(x, book);
  const notePreview = cleanNotePreview(x.note);
  const showMeta = Boolean(qtyText || alert || notePreview);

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
        <ProductImage src={x.imageThumbUrl ?? x.imageUrl} className="row-thumb" />
      )}

      <motion.div
        className="description min-w-0"
        animate={{ opacity: !selecting && checked ? 0.56 : 1 }}
        transition={timing.quick}
      >
        <Button className="item" onClick={selecting ? onToggleMark : onEdit}>
          <span className="product-name">
            <AnimatePresence initial={false}>
              <motion.span
                key={x.name}
                initial={{ x: -4, opacity: 0 }}
                animate={{ x: 0, opacity: 1 }}
                exit={{ x: 4, opacity: 0 }}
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

          {showMeta && (
            <span className="row-subline">
              {qtyText && <span className="row-qty">{qtyText}</span>}
              {alert && <span className="sodium avoid">{alert}</span>}
              {notePreview && <span className="row-note line-clamp-1">{notePreview}</span>}
            </span>
          )}
        </Button>
      </motion.div>

      <Button
        className={'price ' + (isStorePrice ? 'is-store' : isEstimatedPrice ? 'is-web' : 'is-none')}
        title={isStorePrice ? 'Precio confirmado en tienda' : 'Tocar para confirmar o editar precio'}
        aria-expanded={priceOpen}
        onClick={onTogglePrice}
      >
        {hasDiscount && <s className="price-list">{money(x.listPriceCop)}</s>}
        <span className="price-main">
          {store && isStorePrice && <Check size={11} strokeWidth={2.5} className="price-check" />}
          {money(amount)}
        </span>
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

      {store && prefs.careAboutSodium && x.lowSodiumSwap && !selecting && (
        <Button className="swap" onClick={onSwap}>
          <ArrowLeftRight size={13} />
          Cambiar por {x.lowSodiumSwap}
        </Button>
      )}
    </motion.div>
  );
}
