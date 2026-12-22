import { expect, it } from 'vitest';
import { readRates, exchange } from '../src/features/compras/currency';
const rates = readRates(
  ['COP', 'EUR'].map((quote, i) => ({ quote, base: 'USD', rate: i ? 0.8 : 4000, date: '2026-01-02' })),
);
it('uses USD cross rates and accepts both decimal conventions', () => {
  const usd = exchange('USD', rates);
  expect(usd.parse('10,50')).toBe(42000);
  expect(usd.parse('10.50')).toBe(42000);
  expect(exchange('EUR', rates).input(42000)).toBe('8.40');
  expect(exchange('EUR', rates).parse('8,40')).toBe(42000);
});
it('keeps the original COP amount when editing rounded prices', () => {
  const usd = exchange('USD', rates);
  expect(usd.parse(usd.input(3799), 3799)).toBe(3799);
  expect(exchange('COP', {}).parse('14.500')).toBe(14500);
});
it('refuses unknown quotes, invalid amounts, and missing rates', () => {
  expect(readRates([{ base: 'USD', quote: 'COP', rate: 0, date: '2026-01-02' }])).toEqual({});
  expect(exchange('EUR', {}).parse('10')).toBeUndefined();
  for (const input of ['-1', '0,0012', 'USD 12', '8..0', '9999999999'])
    expect(exchange('USD', rates).parse(input)).toBeUndefined();
});
