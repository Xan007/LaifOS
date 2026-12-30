import { useState, useRef } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, X } from 'lucide-react';
import { isPackageWeightUnit, type ShoppingItem } from '@laifos/core';
import { SPRING_TACTILE } from '../../lib/motion';
import { useCurrency, exchange, type Currency } from './currency';
import { Button, Input } from './Controls';

function unitPriceScopeLabel(
  quantity?: number,
  itemUnit?: ShoppingItem['unit'],
  measureLabel?: string,
): string {
  if (itemUnit && isPackageWeightUnit(itemUnit)) {
    return `Precio por ${measureLabel || `${quantity ?? 1} ${itemUnit}`}`;
  }
  if (quantity && quantity > 1) {
    if (itemUnit === 'paq') return 'Precio por paquete';
    if (itemUnit === 'und') return 'Precio por unidad';
    if (itemUnit) return `Precio por ${itemUnit}`;
  }
  return '';
}

export function InlinePrice({
  name,
  amount,
  priceSource = 'none',
  quantity,
  itemUnit,
  measureLabel,
  save,
  close,
}: {
  name?: string;
  amount?: number;
  priceSource?: 'store' | 'web' | 'none';
  quantity?: number;
  itemUnit?: ShoppingItem['unit'];
  measureLabel?: string;
  save: (n: number) => void;
  close: () => void;
}) {
  const fx = useCurrency();
  const [initial] = useState(fx);
  const [code, choose] = useState(initial.code);
  const [text, type] = useState(priceSource === 'store' ? initial.input(amount) : '');
  const field = useRef<HTMLInputElement>(null);
  const rates = initial.rates.COP ? initial.rates : fx.rates;
  const unit = exchange(code, rates);
  const next: Currency =
    code === 'COP' && initial.code !== 'COP' && initial.code !== 'USD'
      ? initial.code
      : code === 'USD'
        ? 'COP'
        : 'USD';
  const value = unit.parse(text, priceSource === 'store' ? amount : undefined);

  function switchTo(currency: Currency) {
    if (currency !== 'COP' && !rates.COP) fx.request();
    choose(currency);
    type('');
    field.current?.focus();
  }

  const reduced = useReducedMotion();
  const canQuickConfirm = amount != null && priceSource !== 'store';
  const scopeLabel = unitPriceScopeLabel(quantity, itemUnit, measureLabel);
  const multipliesByQty =
    quantity != null && quantity > 1 && (!itemUnit || !isPackageWeightUnit(itemUnit));
  const totalPreview = multipliesByQty && value != null ? Math.round(value * quantity) : undefined;

  return (
    <motion.div
      initial={reduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduced ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.97 }}
      transition={SPRING_TACTILE}
      className="price-popover"
      role="dialog"
      aria-label={name ? `Confirmar precio de ${name}` : 'Confirmar precio en tienda'}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
    >
      <div className="price-popover-head">
        <span className="price-popover-ref">
          {amount != null
            ? priceSource === 'store'
              ? `Tienda: ${initial.money(amount)}`
              : `Web: ${initial.money(amount)}`
            : scopeLabel || 'Sin precio guardado'}
          {amount != null && scopeLabel ? ` (${scopeLabel.toLowerCase()})` : ''}
        </span>
        <Button className="price-popover-close" aria-label="Cerrar" onClick={close}>
          <X size={15} />
        </Button>
      </div>

      {canQuickConfirm && (
        <Button
          variant="primary"
          className="price-confirm-tap"
          onClick={() => save(amount)}
        >
          <Check size={16} />
          Confirmar {initial.money(amount)} en tienda
        </Button>
      )}

      <form
        className="price-popover-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (value != null) save(value);
        }}
      >
        <Button
          className="price-currency-toggle"
          title={'Cambiar a ' + next}
          aria-label={'Cambiar a ' + next}
          onClick={() => switchTo(next)}
        >
          {code}
        </Button>
        <Input
          ref={field}
          autoFocus={!canQuickConfirm}
          placeholder={canQuickConfirm ? '¿Otro precio?' : `Precio en ${code}`}
          aria-label="Otro precio real en tienda"
          inputMode="decimal"
          maxLength={18}
          value={text}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const raw = e.target.value;
            const prefix = raw.match(/^(USD|US\$|COP)\s*/i);
            if (prefix) {
              switchTo(prefix[1].toUpperCase() === 'COP' ? 'COP' : 'USD');
              type(raw.slice(prefix[0].length));
            } else type(raw);
          }}
        />
        <Button
          type="submit"
          variant={canQuickConfirm ? undefined : 'primary'}
          className="price-save-btn"
          disabled={value == null}
        >
          Guardar precio real
        </Button>
      </form>

      {!unit.available ? (
        <small>{fx.status || 'Sin tasa'}</small>
      ) : value == null && text ? (
        <small>Revisa el importe</small>
      ) : totalPreview != null ? (
        <small>
          Total por {quantity} {itemUnit === 'paq' ? 'paq' : itemUnit === 'und' ? 'und' : itemUnit}:{' '}
          {initial.money(totalPreview)}
        </small>
      ) : initial.code !== code && value != null ? (
        <small>≈ {initial.money(value)}</small>
      ) : null}
    </motion.div>
  );
}
