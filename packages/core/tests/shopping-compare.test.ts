import { describe, expect, it } from 'vitest';
import { evaluateProductComparison, priceBookSchema } from '../src/index.ts';

describe('evaluateProductComparison', () => {
  it('converts kg <-> g and l <-> ml accurately and detects incompatible units', () => {
    const res = evaluateProductComparison([
      { id: 'a', label: 'Avena 500 g', priceCop: 5000, quantity: 500, unit: 'g' },
      { id: 'b', label: 'Avena 1 kg', priceCop: 8000, quantity: 1, unit: 'kg' },
    ]);
    expect(res.comparable).toBe(true);
    expect(res.baseUnit).toBe('100g');
    expect(res.verdictTone).toBe('clear_winner');
    expect(res.recommendedId).toBe('b');
    expect(res.candidates.find((c) => c.id === 'a')?.pricePerBaseCop).toBe(1000);
    expect(res.candidates.find((c) => c.id === 'b')?.pricePerBaseCop).toBe(800);
    expect(res.savingsPercent).toBe(20);

    const liquids = evaluateProductComparison([
      { id: 'l1', priceCop: 4500, quantity: 900, unit: 'ml' },
      { id: 'l2', priceCop: 4800, quantity: 1, unit: 'l' },
    ]);
    expect(liquids.comparable).toBe(true);
    expect(liquids.baseUnit).toBe('100ml');
    expect(liquids.recommendedId).toBe('l2');

    const incompatible = evaluateProductComparison([
      { id: 'x', priceCop: 5000, quantity: 500, unit: 'g' },
      { id: 'y', priceCop: 4000, quantity: 6, unit: 'und' },
    ]);
    expect(incompatible.comparable).toBe(false);
    expect(incompatible.incompatibilityNote).toBeTruthy();
  });

  it('returns dont_overthink when price difference is minimal and no sodium alert', () => {
    const res = evaluateProductComparison([
      { id: 'a', label: 'Arroz A', priceCop: 7100, quantity: 1000, unit: 'g' },
      { id: 'b', label: 'Arroz B', priceCop: 7300, quantity: 1000, unit: 'g' },
    ]);
    expect(res.verdictTone).toBe('dont_overthink');
    expect(res.headline).toContain('No te compliques');
  });

  it('returns tradeoff when cheapest option is high sodium and careAboutSodium is enabled', () => {
    const res = evaluateProductComparison(
      [
        { id: 'a', label: 'Queso A', priceCop: 10000, quantity: 250, unit: 'g', nutrition: { sodiumMgPer100g: 480 } },
        { id: 'b', label: 'Queso B', priceCop: 12000, quantity: 250, unit: 'g', nutrition: { sodiumMgPer100g: 110 } },
      ],
      [],
      { careAboutSodium: true },
    );
    expect(res.verdictTone).toBe('tradeoff');
    expect(res.recommendedId).toBe('b');
    expect(res.headline).toContain('sodio');
  });

  it('flags fake discounts, computes COP per 10g protein, and finds cheaper alternatives in PriceBook', () => {
    const book = [
      priceBookSchema.parse({
        id: 'pb-1',
        name: 'Pechuga D1',
        store: 'd1',
        aisle: 'proteinas',
        unit: 'g',
        packageSize: 500,
        confirmedStorePriceCop: 10000,
      }),
    ];
    const res = evaluateProductComparison(
      [
        {
          id: 'a',
          label: 'Pechuga promo',
          priceCop: 16000,
          listPriceCop: 20000,
          quantity: 500,
          unit: 'g',
          aisle: 'proteinas',
          nutrition: { proteinGPer100g: 20, sodiumMgPer100g: 70 },
        },
        {
          id: 'b',
          label: 'Pechuga normal',
          priceCop: 14000,
          quantity: 500,
          unit: 'g',
          aisle: 'proteinas',
          nutrition: { proteinGPer100g: 20, sodiumMgPer100g: 70 },
        },
      ],
      book,
    );
    expect(res.candidates.find((c) => c.id === 'a')?.fakeDiscount).toBe(true);
    expect(res.candidates.find((c) => c.id === 'b')?.pricePer10gProteinCop).toBe(1400);
    expect(res.cheaperAlternativeInBook).toMatchObject({ entryId: 'pb-1', name: 'Pechuga D1', store: 'd1' });
  });

  it('returns wait_expensive when all options are significantly pricier than habitual PriceBook price', () => {
    const book = [
      priceBookSchema.parse({
        id: 'pb-oil',
        name: 'Aceite oliva',
        store: 'exito',
        aisle: 'despensa',
        unit: 'ml',
        packageSize: 500,
        confirmedStorePriceCop: 18000,
      }),
    ];
    const res = evaluateProductComparison(
      [
        { id: 'a', label: 'Aceite oliva', priceCop: 24000, quantity: 500, unit: 'ml', priceBookId: 'pb-oil' },
        { id: 'b', label: 'Aceite oliva', priceCop: 26000, quantity: 500, unit: 'ml', priceBookId: 'pb-oil' },
      ],
      book,
    );
    expect(res.verdictTone).toBe('wait_expensive');
    expect(res.headline).toContain('más caros');
  });
});
