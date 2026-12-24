import { purchaseUnit, findPrice, getEffectivePrice, type ShoppingGroup, type PriceBookEntry } from '@laifos/core';
import type { Promo } from './types';
export type Line = ShoppingGroup['items'][number];
type Unit = PriceBookEntry['unit'];

const VOLUME_TOKEN_RE = /\b\d+(?:[.,]\d+)?\s*(?:ml|l|lt|cc|cm3)\b/i;
const WEIGHT_TOKEN_RE = /\b\d+(?:[.,]\d+)?\s*(?:g|gr|kg|lb|oz)\b/i;
const PACK_COUNT_RE = /\b(?:x\s*\d+|\d+\s*und|docena)\b/i;

export function allowedUnitsForItem(item: { name: string; aisle?: PriceBookEntry['aisle']; unit?: Unit }): Unit[] {
  const n = item.name.trim();
  let base: Unit[];
  if (VOLUME_TOKEN_RE.test(n) || item.unit === 'ml' || item.unit === 'l' || item.aisle === 'bebidas') {
    base = ['und', 'paq', 'ml', 'l'];
  } else if (
    WEIGHT_TOKEN_RE.test(n) ||
    item.unit === 'g' ||
    item.unit === 'kg' ||
    item.aisle === 'proteinas' ||
    item.aisle === 'frutas_verduras' ||
    item.aisle === 'panaderia'
  ) {
    base = ['und', 'paq', 'g', 'kg'];
  } else if (PACK_COUNT_RE.test(n)) {
    base = ['und', 'paq'];
  } else {
    base = ['und', 'paq', 'g', 'kg', 'ml', 'l'];
  }
  if (item.unit && !base.includes(item.unit)) {
    return [...base, item.unit];
  }
  return base;
}
export function fromBook(p: PriceBookEntry, quantity = 1): Line {
  return {
    name: p.name,
    quantity,
    unit: p.packageSize ? 'paq' : p.unit,
    priceBookId: p.id,
    ean: p.ean,
    store: p.store,
    aisle: p.aisle,
    estimatedPriceCop: getEffectivePrice(p).priceCop,
  };
}
export function measure(x: Line, book: PriceBookEntry[]) {
  const p = findPrice(x, book),
    count = x.quantity.toLocaleString('es-CO', { maximumFractionDigits: 5 });
  return p?.packageSize && purchaseUnit(x, p) === 'paq'
    ? (x.quantity === 1 ? '' : count + ' × ') + p.packageSize.toLocaleString('es-CO') + ' ' + p.unit
    : count + ' ' + x.unit;
}
export const normalized = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
export const suggestions = (q: string, book: PriceBookEntry[]) =>
  book.filter((p) => normalized(p.name).includes(normalized(q)) || p.ean === q.trim()).slice(0, 5);
const dayNumber = (d: string) => Date.parse(d + 'T00:00:00Z') / 86400000;
export function displayDay(day: string, today: string, month = true) {
  const delta = dayNumber(day) - dayNumber(today);
  if (delta === 0) return 'Hoy';
  if (delta === 1) return 'Mañana';
  if (!Number.isFinite(delta)) return 'Reciente';
  const d = new Date(day + 'T00:00:00Z');
  const weekday = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'][d.getUTCDay()];
  return (
    weekday +
    ' ' +
    d.getUTCDate() +
    (month
      ? ' ' + ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'][d.getUTCMonth()]
      : '')
  );
}
export function groupPromos(offers: Promo[], today: string) {
  const groups = new Map<string, (Promo & { start: string; end: string })[]>();
  const dated = offers.map((p) => {
    const date = new Date(p.publishedAt ?? '');
    const start =
      p.day ??
      (Number.isFinite(date.valueOf()) ? date.toLocaleDateString('sv-SE', { timeZone: 'America/Bogota' }) : today);
    return { ...p, start };
  });
  for (const p of dated.sort((a, b) => a.start.localeCompare(b.start))) {
    const { start } = p;
    const title = p.title.replace(/\s*\(confirmar en tienda\)\s*$/i, '').trim();
    const key = JSON.stringify([normalized(title), p.paymentMethod, p.postUrl, [...p.categories].sort()]);
    const rows = groups.get(key) ?? [];
    const last = rows.at(-1);
    if (last && dayNumber(start) - dayNumber(last.end) <= 1) last.end = start;
    else rows.push({ ...p, title, start, end: start });
    groups.set(key, rows);
  }
  return [...groups.values()]
    .flat()
    .filter((p) => p.end >= today)
    .sort((a, b) => a.start.localeCompare(b.start))
    .map((p) => ({
      ...p,
      active: p.start <= today,
      date:
        p.start === p.end
          ? displayDay(p.start, today)
          : displayDay(p.start, today, p.start.slice(0, 7) !== p.end.slice(0, 7)) + ' – ' + displayDay(p.end, today),
    }));
}
