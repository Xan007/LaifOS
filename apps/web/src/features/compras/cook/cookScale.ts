import {
  cookProgressKey,
  formatStepTextForScale,
  resolveStepIngredients,
  type CookActiveSwap,
  type ShoppingGroup,
} from '@laifos/core';

export function savedScale(id: string) {
  try {
    const scale = JSON.parse(localStorage.getItem(cookProgressKey(id)) ?? '{}')?.scale;
    return scale === 2 || scale === 4 ? scale : 1;
  } catch {
    return 1;
  }
}

// Keep the saved recipe unchanged, including when appending a cooking note or applying live swaps.
export function scaledRecipe(
  group: ShoppingGroup,
  scale: number,
  activeSwaps?: readonly CookActiveSwap[],
): ShoppingGroup {
  if (scale === 1 && !activeSwaps?.length) return group;
  const scaledItems = group.items.map((item) => ({
    ...item,
    quantity: Number((item.quantity * scale).toFixed(3)),
    ...(item.recipeQuantity != null
      ? { recipeQuantity: Number((item.recipeQuantity * scale).toFixed(3)) }
      : {}),
  }));
  return {
    ...group,
    servings: group.servings && Number((group.servings * scale).toFixed(2)),
    items: scaledItems,
    steps: group.steps?.map((step) => {
      const resolvedIngredients = resolveStepIngredients(step, group.items, scale, activeSwaps);
      return {
        ...step,
        text: formatStepTextForScale(step, group.items, scale, activeSwaps),
        ...(resolvedIngredients.length ? { ingredients: resolvedIngredients } : {}),
      };
    }),
  };
}
