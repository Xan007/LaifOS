import { resolveGroupItemPriceCop, type ShoppingGroup, type ShoppingItem, type PriceBookEntry } from '@laifos/core';

export function missingLabel(count: number) {
  return count === 1 ? 'Falta 1 precio' : `Faltan ${count} precios`;
}

export function groupEstimate(group: ShoppingGroup, book: PriceBookEntry[], items: ShoppingItem[], money: (n: number) => string) {
  const prices = group.items.map(item => resolveGroupItemPriceCop(item, group.store, book, items));
  const missing = prices.filter(p => p.unitPriceCop == null).length;
  if (!prices.length) return '';
  if (missing === prices.length) return missingLabel(missing);
  const amount = prices.reduce((sum, p) => sum + p.totalCop, 0);
  return `~${money(amount)}${missing ? ' (' + missingLabel(missing).toLowerCase() + ')' : ''}`;
}
