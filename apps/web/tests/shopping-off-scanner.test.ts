import { describe, expect, it } from 'vitest';
import { priceBookSchema, shoppingItemSchema } from '@laifos/core';
import { scannerHitToPriceBook } from '../src/features/compras/scannerOffHelpers';

describe('scannerHitToPriceBook (Open Food Facts)', () => {
  it('converts OffProduct search hits cleanly without throwing ZodError and preserves product name + photo', () => {
    const entry = scannerHitToPriceBook(
      {
        code: '7702177001234',
        name: 'Yogur Alquería Cuchareable',
        brand: 'Alquería',
        imageUrl: 'https://images.openfoodfacts.org/images/products/770/217/700/1234/front_es.jpg',
        imageThumbUrl: 'https://images.openfoodfacts.org/images/products/770/217/700/1234/front_es.200.jpg',
        packageSize: 150,
        unit: 'g',
        novaGroup: 3,
        nutriscore: 'b',
        nutrition: { sodiumMg: 65, sugarG: 11, saturatedFatG: 1.5 },
      },
      {
        fallbackName: 'Alqueria',
        preferredStore: 'exito',
        book: [],
      },
    );

    expect(entry).not.toBeNull();
    expect(entry?.name).toBe('Yogur Alquería Cuchareable');
    expect(entry?.brand).toBe('Alquería');
    expect(entry?.ean).toBe('7702177001234');
    expect(entry?.imageUrl).toContain('openfoodfacts.org');
    expect(entry?.nutrition?.sodiumMgPer100g).toBe(65);
    expect(entry?.nutrition?.healthVerdict).toBe('good');
    expect(entry?.nutrition?.source).toBe('openfoodfacts');
  });

  it('handles hits with empty or invalid image URLs and missing nutrition gracefully', () => {
    const entry = scannerHitToPriceBook(
      {
        code: 'invalid-code',
        name: 'Avena Alquería',
        brand: 'ALQUERIA',
        imageUrl: '',
        nutrition: undefined,
      },
      {
        fallbackName: 'Alqueria',
        preferredStore: 'exito',
        book: [],
      },
    );

    expect(entry).not.toBeNull();
    expect(entry?.name).toBe('Avena Alquería');
    expect(entry?.ean).toBeUndefined();
    expect(entry?.imageUrl).toBeUndefined();
  });

  it('accepts both HTTPS URLs and compressed data:image uploads in shopping schemas', () => {
    const dataUrl = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
    const bookItem = priceBookSchema.parse({
      id: crypto.randomUUID(),
      name: 'Yogur griego',
      imageUrl: dataUrl,
      imageThumbUrl: dataUrl,
    });
    expect(bookItem.imageUrl).toBe(dataUrl);

    const listItem = shoppingItemSchema.parse({
      id: crypto.randomUUID(),
      name: 'Yogur griego',
      imageUrl: 'https://images.openfoodfacts.org/example.jpg',
      imageThumbUrl: dataUrl,
    });
    expect(listItem.imageThumbUrl).toBe(dataUrl);
  });
});
