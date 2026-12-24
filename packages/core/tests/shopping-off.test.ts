import { describe, expect, it } from 'vitest';
import {
  groupItemsByGroupName,
  parseQuantityLabel,
  priceBookSchema,
  shoppingItemSchema,
  sodiumVerdict,
  stripGroupPrefix,
  upsertPriceBookFromItem,
} from '../src/index.ts';

describe('shopping OFF helpers', () => {
  it('parses quantity labels cleanly', () => {
    expect(parseQuantityLabel('500 g')).toEqual({ packageSize: 500, unit: 'g' });
    expect(parseQuantityLabel('1 L')).toEqual({ packageSize: 1, unit: 'l' });
    expect(parseQuantityLabel('1,3 kg')).toEqual({ packageSize: 1.3, unit: 'kg' });
    expect(parseQuantityLabel('250 ml')).toEqual({ packageSize: 250, unit: 'ml' });
    expect(parseQuantityLabel('6 x 330 ml')).toEqual({ packageSize: 1980, unit: 'ml' });
    expect(parseQuantityLabel('12 und')).toEqual({ packageSize: 12, unit: 'und' });
    expect(parseQuantityLabel('Alquería')).toBeUndefined();
    expect(parseQuantityLabel(undefined)).toBeUndefined();
  });

  it('classifies sodium under Colombia Ley 2120 thresholds', () => {
    expect(sodiumVerdict(undefined)).toBe('unknown');
    expect(sodiumVerdict(60)).toBe('low');
    expect(sodiumVerdict(120)).toBe('low');
    expect(sodiumVerdict(121)).toBe('medium');
    expect(sodiumVerdict(299)).toBe('medium');
    expect(sodiumVerdict(300)).toBe('high');
    expect(sodiumVerdict(550)).toBe('high');
  });

  it('preserves imageUrl and imageThumbUrl on schemas and price book upsert', () => {
    const item = shoppingItemSchema.parse({
      id: 'item-1',
      name: 'Leche Alquería',
      imageUrl: 'https://images.openfoodfacts.org/images/products/770/217/700/9642/front_es.18.400.jpg',
      imageThumbUrl: 'https://images.openfoodfacts.org/images/products/770/217/700/9642/front_es.18.200.jpg',
    });
    expect(item.imageThumbUrl).toContain('front_es.18.200.jpg');

    // Backward compatibility without images
    const legacy = priceBookSchema.parse({ id: 'pb-1', name: 'Arroz' });
    expect(legacy.imageUrl).toBeUndefined();
    expect(legacy.imageThumbUrl).toBeUndefined();

    // Rejects http:// on imageThumbUrl
    expect(() =>
      priceBookSchema.parse({ id: 'pb-2', name: 'Bad', imageThumbUrl: 'http://example.com/a.jpg' }),
    ).toThrow();

    const { entry } = upsertPriceBookFromItem([], item);
    expect(entry?.imageThumbUrl).toBe(item.imageThumbUrl);
    expect(entry?.imageUrl).toBe(item.imageUrl);
  });

  it('groups items by groupName and strips redundant prefixes', () => {
    const items = [
      shoppingItemSchema.parse({ id: '1', name: 'Pasta Alfredo (500 g) - Crema de leche', groupName: 'Pasta Alfredo', groupId: 'g1' }),
      shoppingItemSchema.parse({ id: '2', name: 'Aguacate' }),
      shoppingItemSchema.parse({ id: '3', name: 'Pasta Alfredo - Parmesano', groupName: 'Pasta Alfredo', groupId: 'g1' }),
    ];
    const grouped = groupItemsByGroupName(items);
    expect(grouped.groups).toHaveLength(1);
    expect(grouped.groups[0]!.name).toBe('Pasta Alfredo');
    expect(grouped.groups[0]!.items).toHaveLength(2);
    expect(grouped.loose).toHaveLength(1);
    expect(grouped.loose[0]!.name).toBe('Aguacate');

    expect(stripGroupPrefix('Pasta Alfredo (500 g) - Crema de leche', 'Pasta Alfredo')).toBe('Crema de leche');
    expect(stripGroupPrefix('Pasta Alfredo - Parmesano', 'Pasta Alfredo')).toBe('Parmesano');
    expect(stripGroupPrefix('Aguacate', 'Pasta Alfredo')).toBe('Aguacate');
  });
});
