import { cookProgressKey, type ShoppingGroup } from '@laifos/core';

export function savedScale(id: string) {
  try {
    const scale = JSON.parse(localStorage.getItem(cookProgressKey(id)) ?? '{}')?.scale;
    return scale === 2 || scale === 4 ? scale : 1;
  } catch {
    return 1;
  }
}

// Keep the saved recipe unchanged, including when appending a cooking note.
export function scaledRecipe(group: ShoppingGroup, scale: number): ShoppingGroup {
  if (scale === 1) return group;
  return {
    ...group,
    servings: group.servings && group.servings * scale,
    items: group.items.map(item => ({ ...item, quantity: Number((item.quantity * scale).toFixed(3)) })),
    steps: group.steps?.map(step => ({
      ...step,
      ingredients: step.ingredients?.map(label =>
        label.replace(/^(\s*)(\d+(?:[.,]\d+)?)(?![\d.,/])/,
          (_, space: string, value: string) =>
            space + String(Number((Number(value.replace(',', '.')) * scale).toFixed(3))).replace('.', ',')),
      ),
    })),
  };
}
