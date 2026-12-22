import { useState } from 'react';
import { Check, RefreshCw } from 'lucide-react';
import { names, codes, exchange, useCurrency, type Currency } from './currency';
import { Button, Input } from './Controls';
export function CurrencyPanel({
  preferred = 'COP',
  save,
}: {
  preferred?: Currency;
  save: (code: Currency) => Promise<void>;
}) {
  const { rates, status, request } = useCurrency();
  const [code, choose] = useState(preferred),
    [amount, type] = useState('1'),
    [error, fail] = useState(false);
  const target = exchange(code, rates);
  const quote = rates[code];
  const date = [rates.COP?.date, quote?.date].sort()[0];
  const value = /^\d{1,9}([.,]\d{1,2})?$/.test(amount) ? Number(amount.replace(',', '.')) : undefined;
  return (
    <>
      <div className="fields">
        <div className="bar">
          <label>
            En USD
            <Input
              aria-label="Importe en USD"
              inputMode="decimal"
              value={amount}
              onChange={(e) => type(e.target.value)}
              maxLength={12}
            />
          </label>
          <strong>
            {value != null && rates.COP && quote ? target.money(value * rates.COP.rate) + ' ' + code : '—'}
          </strong>
        </div>
        <div className="bar">
          <div className="grow">
            <small>
              {date
                ? 'Frankfurter, ' +
                  new Date(date + 'T00:00:00Z').toLocaleDateString('es-CO', { dateStyle: 'medium', timeZone: 'UTC' })
                : 'Tasa de referencia de Frankfurter'}
            </small>
            <small>{status}</small>
          </div>
          <Button aria-label="Actualizar tasa" disabled={status.startsWith('Actualizando')} onClick={request}>
            <RefreshCw size={16} />
          </Button>
        </div>
        <div>
          {codes.map((c) => (
            <Button key={c} className="book-row" aria-pressed={code === c} onClick={() => choose(c)}>
              <span>
                {names[c]} <small>{c}</small>
              </span>
              {code === c && <Check size={17} />}
            </Button>
          ))}
        </div>
        <small>
          Los importes se guardan en pesos colombianos. Al cambiar la moneda se recalcula la vista con la última tasa
          disponible.
        </small>
        {!target.available && <small>Necesitas una tasa para usar {code}.</small>}
        {error && <p role="alert">No se pudo guardar la moneda.</p>}
      </div>
      <Button variant="primary" disabled={!target.available} onClick={() => save(code).catch(() => fail(true))}>
        Usar {code}
      </Button>
    </>
  );
}
