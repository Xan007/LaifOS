import { describe, expect, it } from 'vitest';
import {
  applyCookCompletion,
  buildCalibrationSuggestions,
  computeRecipeCostSummary,
  createTimerSeconds,
  estimateRecipeNutritionPerServing,
  extendTimer,
  filterShoppingGroups,
  formatRecipeTimingSummary,
  formatStepTextForScale,
  mergeGroupsIntoShoppingList,
  parseCookVoiceCommand,
  priceBookSchema,
  resolveStepIngredients,
  shoppingGroupSchema,
} from '../src/index.ts';

describe('cook intelligence helpers', () => {
  it('resolves ID-linked and fractional step ingredients with scaling and active swaps', () => {
    const items = [
      { id: 'cerdo', name: 'Cerdo', quantity: 1, unit: 'paq' as const, recipeQuantity: 300, recipeUnit: 'g' as const, aisle: 'proteinas' as const },
      { id: 'hierbas', name: 'Hierbas frescas', quantity: 1, unit: 'paq' as const, recipeQuantity: 20, recipeUnit: 'g' as const, aisle: 'frutas_verduras' as const },
    ];
    const step = {
      text: 'Dora {{cerdo}} y agrega {{hierbas}}.',
      ingredientRefs: [
        { ingredientId: 'cerdo' },
        { ingredientId: 'hierbas', fraction: 0.5, note: 'mitad' },
      ],
    };

    expect(resolveStepIngredients(step, items, 2)).toEqual([
      '600 g Cerdo',
      '20 g Hierbas frescas (mitad)',
    ]);
    expect(formatStepTextForScale(step, items, 2)).toBe(
      'Dora 600 g Cerdo y agrega 20 g Hierbas frescas (mitad).',
    );

    const swapped = [{ originalName: 'Cerdo', replacementName: 'Pollo', ratio: 1, note: 'Más rápido' }];
    expect(resolveStepIngredients(step, items, 1, swapped)[0]).toBe('300 g Pollo');
    expect(formatStepTextForScale({ text: 'Dora 300 g de cerdo 6 min a 180 °C.' }, items, 2)).toBe(
      'Dora 600 g de cerdo 6 min a 180 °C.',
    );
  });

  it('prorates recipe usage cost vs package purchase cost and skips pantry staples when asked', () => {
    const book = [
      priceBookSchema.parse({
        id: 'b-paprika',
        name: 'Páprika',
        unit: 'g',
        packageSize: 50,
        onlinePriceCop: 10000,
        aisle: 'despensa',
      }),
      priceBookSchema.parse({
        id: 'b-pasta',
        name: 'Pasta',
        unit: 'g',
        packageSize: 500,
        onlinePriceCop: 6000,
        aisle: 'despensa',
        nutrition: {
          source: 'manual',
          updatedAt: '2026-12-01T00:00:00Z',
          healthVerdict: 'good',
          proteinGPer100g: 12,
          sodiumMgPer100g: 10,
        },
      }),
    ];
    const group = shoppingGroupSchema.parse({
      id: 'r-1',
      name: 'Pasta especiada',
      kind: 'recipe',
      servings: 2,
      items: [
        { id: 'i-pasta', name: 'Pasta', quantity: 1, unit: 'paq', recipeQuantity: 250, recipeUnit: 'g', priceBookId: 'b-pasta', aisle: 'despensa' },
        { id: 'i-paprika', name: 'Páprika', quantity: 1, unit: 'paq', recipeQuantity: 1, recipeUnit: 'cdta', pantryStaple: true, priceBookId: 'b-paprika', aisle: 'despensa' },
      ],
    });

    const cost = computeRecipeCostSummary(group, book);
    expect(cost.shoppingTotalCop).toBe(6000);
    expect(cost.usageTotalCop).toBe(4000); // 3000 pasta + 1000 (5ml / 50g) paprika
    expect(cost.costPerServingCop).toBe(2000);

    const nut = estimateRecipeNutritionPerServing(group, book);
    expect(nut).toEqual({ proteinG: 15, sodiumMg: 13 });

    const list = mergeGroupsIntoShoppingList([], [group], book, {
      scale: 3,
      excludePantryStaples: true,
    });
    expect(list.map((it) => it.name)).toEqual(['Pasta']);
    expect(list[0]?.quantity).toBe(2); // 750g needed -> 2 x 500g packs
  });

  it('tracks timer extensions and recommends calibration after 2 consecutive same-direction cooks', () => {
    const t = createTimerSeconds('t1', 'Dorar cerdo', 360, 1000, 's1');
    const extended = extendTimer(t, 120, 361000);
    expect(extended.initialDurationMs).toBe(360_000);
    expect(extended.extendedSeconds).toBe(120);

    const recipe = shoppingGroupSchema.parse({
      id: 'rec-cal',
      name: 'Cerdo dorado',
      kind: 'recipe',
      steps: [{ id: 's1', title: 'Dorar cerdo', text: 'Dora 6 min', durationMinutes: 6 }],
      items: [{ name: 'Cerdo', quantity: 300, unit: 'g', aisle: 'proteinas' }],
    });

    const first = applyCookCompletion(recipe, {
      cookedAt: '2026-12-01T18:00:00Z',
      stepDeltas: [{ stepId: 's1', plannedSeconds: 360, actualSeconds: 480 }],
    });
    expect(first.updatedGroup.cookCount).toBe(1);
    expect(first.updatedGroup.stepCalibrations?.[0]?.streak).toBe(1);
    expect(first.proposals[0]?.recommended).toBe(false);

    const second = buildCalibrationSuggestions(first.updatedGroup, [
      { stepId: 's1', plannedSeconds: 360, actualSeconds: 480 },
    ]);
    expect(second.proposals[0]?.recommended).toBe(true);
    expect(second.proposals[0]?.suggestedSeconds).toBe(480);

    const applied = applyCookCompletion(first.updatedGroup, {
      cookedAt: '2026-12-02T18:00:00Z',
      actualServings: 3,
      note: 'Subir agua',
      stepDeltas: [{ stepId: 's1', plannedSeconds: 360, actualSeconds: 480 }],
      acceptStepIds: ['s1'],
    });
    expect(applied.updatedGroup.steps?.[0]?.durationMinutes).toBe(8);
    expect(applied.updatedGroup.cookCount).toBe(2);
    expect(applied.updatedGroup.cookHistory?.[0]?.actualServings).toBe(3);
    expect(applied.updatedGroup.stepCalibrations).toBeUndefined();
  });

  it('formats timing breakdown, parses Spanish voice commands, and filters recipes', () => {
    expect(
      formatRecipeTimingSummary({ activeMinutes: 10, cookMinutes: 15, restMinutes: 120 }),
    ).toEqual({
      totalLabel: '25 min',
      breakdownParts: ['10 min activo', '15 min cocción'],
      restLeadLabel: 'Reposar 2 h antes',
    });

    expect(parseCookVoiceCommand('Siguiente')).toEqual({ type: 'next' });
    expect(parseCookVoiceCommand('pausa el tiempo')).toEqual({ type: 'toggle_timer' });
    expect(parseCookVoiceCommand('más dos minutos')).toEqual({ type: 'extend_timer', seconds: 120 });
    expect(parseCookVoiceCommand('anterior')).toEqual({ type: 'prev' });
    expect(parseCookVoiceCommand('repite eso')).toEqual({ type: 'repeat' });
    expect(parseCookVoiceCommand('qué bonito día')).toBeNull();

    const groups = [
      shoppingGroupSchema.parse({ id: 'g1', name: 'Huevos rápidos', kind: 'recipe', prepMinutes: 10, effort: 'heavy_day', mealType: 'breakfast', onePan: true, items: [{ name: 'Huevo', quantity: 2, unit: 'und' }] }),
      shoppingGroupSchema.parse({ id: 'g2', name: 'Estofado', kind: 'recipe', prepMinutes: 90, effort: 'project', mealType: 'dinner', items: [{ name: 'Carne', quantity: 500, unit: 'g' }] }),
    ];
    expect(filterShoppingGroups(groups, { effort: 'heavy_day', maxMinutes: 15, onePan: true }).map((g) => g.id)).toEqual(['g1']);
    expect(filterShoppingGroups(groups, { query: 'carne' }).map((g) => g.id)).toEqual(['g2']);
  });
});
