import { createContext, useContext } from 'react';
import type { ShoppingPreferences } from '@laifos/core';
export type Currency = NonNullable<ShoppingPreferences['currency']>;
export const names: Record<Currency, string> = {
  COP: 'Peso colombiano',
  USD: 'Dólar estadounidense',
  EUR: 'Euro',
  MXN: 'Peso mexicano',
  ARS: 'Peso argentino',
  CLP: 'Peso chileno',
  PEN: 'Sol peruano',
  GBP: 'Libra esterlina',
};
export const codes = Object.keys(names) as Currency[];
const symbols = { COP: '$', USD: 'US$', EUR: '€', MXN: 'MX$', ARS: 'AR$', CLP: 'CL$', PEN: 'S/', GBP: '£' };
export type Rates = Partial<Record<Currency, { rate: number; date: string }>>;
export function readRates(raw: unknown): Rates {
  const result: Rates = {};
  if (Array.isArray(raw))
    for (const x of raw) {
      if (
        x?.base === 'USD' &&
        codes.includes(x.quote) &&
        x.quote !== 'USD' &&
        Number.isFinite(x.rate) &&
        x.rate > 0 &&
        typeof x.date === 'string' &&
        /^\d{4}-\d\d-\d\d$/.test(x.date) &&
        Number.isFinite(Date.parse(x.date))
      )
        result[x.quote as Currency] = { rate: x.rate, date: x.date };
    }
  if (result.COP) result.USD = { rate: 1, date: result.COP.date };
  return result;
}
export function exchange(code: Currency, rates: Rates) {
  const factor = code === 'COP' ? 1 : rates.COP && rates[code] ? rates[code].rate / rates.COP.rate : undefined;
  const digits = code === 'COP' || code === 'CLP' ? 0 : 2;
  const format = new Intl.NumberFormat('es-CO', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  function input(cop?: number) {
    return cop == null || !factor ? '' : (cop * factor).toFixed(digits);
  }
  function parse(text: string, original?: number) {
    if (!factor || !text.trim()) return undefined;
    if (original != null && text === input(original)) return original;
    const clean = text.trim().replace(/^\$\s*/, '');
    const decimal = digits && /[.,]\d{1,2}$/.test(clean);
    const whole = decimal ? clean.replace(/[.,]\d{1,2}$/, '') : clean;
    if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+|\d{1,3}(?:,\d{3})+)$/.test(whole)) return undefined;
    const value = Number(whole.replace(/[.,]/g, '') + (decimal ? '.' + clean.slice(whole.length + 1) : ''));
    const cop = Math.round(value / factor);
    return cop <= 999999999 && (cop > 0 || value === 0) ? cop : undefined;
  }
  function money(v?: number) {
    return v == null ? 'Sin precio' : factor ? symbols[code] + format.format(v * factor) : 'Sin tasa';
  }
  function formattedInput(cop?: number) {
    if (cop == null || !factor) return '';
    return digits === 0 ? format.format(Math.round(cop * factor)) : (cop * factor).toFixed(digits);
  }
  function formatDraft(raw: string) {
    if (digits !== 0) return raw;
    const cleaned = raw.replace(/[^\d]/g, '').slice(0, 9);
    if (!cleaned) return '';
    return format.format(Number(cleaned));
  }
  return { code, symbol: symbols[code], input, formattedInput, formatDraft, parse, money, available: !!factor };
}
export const CurrencyContext = createContext({
  ...exchange('COP', {}),
  rates: {} as Rates,
  request: () => {},
  status: '' as string,
});
export const useCurrency = () => useContext(CurrencyContext);
