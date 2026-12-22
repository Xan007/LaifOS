import { useState, useRef } from 'react';
import { Check } from 'lucide-react';
import { useCurrency, exchange, type Currency } from './currency';
import { Button, Input } from './Controls';
export function InlinePrice({
  amount,
  save,
  close,
}: {
  amount?: number;
  save: (n: number) => void;
  close: () => void;
}) {
  const fx = useCurrency();
  const [initial] = useState(fx);
  const [code, choose] = useState(initial.code);
  const [text, type] = useState(initial.input(amount));
  const field = useRef<HTMLInputElement>(null);
  const rates = initial.rates.COP ? initial.rates : fx.rates;
  const unit = exchange(code, rates);
  const next: Currency =
    code === 'COP' && initial.code !== 'COP' && initial.code !== 'USD'
      ? initial.code
      : code === 'USD'
        ? 'COP'
        : 'USD';
  const value = unit.parse(text, amount);
  function switchTo(currency: Currency) {
    if (currency !== 'COP' && !rates.COP) fx.request();
    choose(currency);
    type('');
    field.current?.focus();
  }
  return (
    <form
      className="inline-price"
      onSubmit={(e) => {
        e.preventDefault();
        if (value != null) save(value);
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) close();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') close();
      }}
    >
      <Button
        title={'Cambiar a ' + next}
        aria-label={'Cambiar a ' + next}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => switchTo(next)}
      >
        {code}
      </Button>
      <Input
        ref={field}
        autoFocus
        placeholder={code}
        aria-label="Precio de tienda"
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
        aria-label="Guardar precio"
        disabled={value == null}
        onMouseDown={(e) => e.preventDefault()}
      >
        <Check size={17} />
      </Button>
      {!unit.available ? (
        <small>{fx.status || 'Sin tasa'}</small>
      ) : value == null && text ? (
        <small>Revisa el importe</small>
      ) : initial.code !== code && value != null ? (
        <small>≈ {initial.money(value)}</small>
      ) : null}
    </form>
  );
}
