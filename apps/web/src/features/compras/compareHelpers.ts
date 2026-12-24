import type { CompareCandidate, ShoppingPreferences } from '@laifos/core';
import type { CompareDraft } from './CompareOptionCard';

export const parsePositiveNumber = (s: string) => {
  const n = Number(s.replace(',', '.').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

export async function readResizedPhotoDataUrl(file: File): Promise<string> {
  const image = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    const ratio = Math.min(1, 1400 / Math.max(image.width, image.height));
    canvas.width = image.width * ratio;
    canvas.height = image.height * ratio;
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.88);
  } finally {
    image.close();
  }
}

export function buildCompareCandidates(
  drafts: readonly CompareDraft[],
  preferredStore: ShoppingPreferences['preferredStore'],
): CompareCandidate[] {
  return drafts.flatMap((d) => {
    const priceCop = parsePositiveNumber(d.price);
    const quantity = parsePositiveNumber(d.quantity);
    if (!priceCop || !quantity) return [];
    const sodium = parsePositiveNumber(d.sodium);
    const protein = parsePositiveNumber(d.protein);
    const sugars = parsePositiveNumber(d.sugars);
    const listPrice = parsePositiveNumber(d.listPrice);
    return [
      {
        id: d.id,
        label: d.label.trim() || undefined,
        priceCop: Math.round(priceCop),
        listPriceCop: listPrice ? Math.round(listPrice) : undefined,
        quantity,
        unit: d.unit,
        aisle: d.aisle,
        priceBookId: d.priceBookId,
        ean: d.ean,
        store: d.store ?? preferredStore,
        nutrition:
          sodium != null || protein != null || sugars != null
            ? { sodiumMgPer100g: sodium, proteinGPer100g: protein, sugarsGPer100g: sugars }
            : undefined,
      },
    ];
  });
}
