import { it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { calendar, mergeGroupsIntoShoppingList, priceBookSchema, shoppingItemSchema } from '@laifos/core';
import { demo } from '../src/features/compras/mocks/demo';
import { Groups, GroupEditor } from '../src/features/compras/Groups';
import { Budget } from '../src/features/compras/Budget';
import { ShoppingRow } from '../src/features/compras/ShoppingRow';
import { RecipeDetail } from '../src/features/compras/RecipeDetail';
import { ProductQuickSheet } from '../src/features/compras/Product';
import { InlinePrice } from '../src/features/compras/InlinePrice';
import { Scanner } from '../src/features/compras/Scanner';
import { CompareSheet } from '../src/features/compras/CompareSheet';
import { NutritionScanSheet } from '../src/features/compras/NutritionScanSheet';
import { Inbox, Offers } from '../src/features/compras/Panels';
import { ShoppingAiNudge } from '../src/features/compras/ShoppingAiNudge';
import { matchReceiptItemsToCart } from '../src/features/compras/ReceiptScanBlock';
import { CookStep } from '../src/features/compras/cook/CookStep';
import { CookMise } from '../src/features/compras/cook/CookMise';
import { CookDone } from '../src/features/compras/cook/CookDone';
import { extractJsonFromAiText, askCookingQuestion } from '../src/features/compras/ask';
import { allowedUnitsForItem, groupPromos, measure, fromBook } from '../src/features/compras/presentation';

it('collapses consecutive Bogota dates, removes duplicates and starts with today only', () => {
  const now = '2026-12-22';
  const days = calendar(new Date(now + 'T12:00:00Z'));
  const promos = groupPromos([...days, ...days].reverse(), now);
  const sale = promos.filter((p) => p.title === 'Canasta del ahorro');
  expect(sale).toHaveLength(1);
  expect(sale[0].date).toBe('Vie 25 – Lun 28 dic');
  const markup = renderToStaticMarkup(<Offers offers={promos} items={[]} offline={false} />);
  expect(markup).toContain('Martes del Campo');
  expect(markup).not.toMatch(/Canasta del ahorro|2026-12-/);
});
it('keeps nonconsecutive promotions separate and labels tomorrow', () => {
  const promos = groupPromos(
    ['23', '25'].map((d) => ({ title: 'Frutas', day: '2026-12-' + d, categories: [] })),
    '2026-12-22',
  );
  expect(promos.map((p) => p.date)).toEqual(['Mañana', 'Vie 25 dic']);
});
it('renders human aisle names in the inbox', () => {
  const markup = renderToStaticMarkup(<Inbox parcel={demo.parcels[0]} process={() => {}} />);
  expect(markup).toContain('Frutas y verduras');
  expect(markup).toContain('Proteínas');
  expect(markup).not.toMatch(/frutas_verduras|proteinas/);
});
it('edits structured products, keeping quantities and package weights separate', () => {
  const { data, prefs } = demo;
  const group = data.groups[1];
  const html = renderToStaticMarkup(
    <GroupEditor data={data} prefs={prefs} save={async () => true} close={() => {}} group={group} />,
  );
  expect(html).toContain('Sumar Queso campesino');
  expect(html).toContain('Quitar Pan tajado');
  expect(html).not.toMatch(/textarea|×4|\b1 g\b/);
  expect(html).toContain('250 g');
  const rows = mergeGroupsIntoShoppingList([], [group, group], data.book);
  expect(rows.map((x) => measure(x, data.book))).toEqual(['2 × 250 g', '2 × 400 g']);
  expect(measure(fromBook(data.book[1]), data.book)).toBe('300 g');
});

it('preloads formatted price, 4 essential fields, + Más detalles collapsed, and Borrar in ProductQuickSheet', () => {
  const { data, prefs } = demo;
  const item = shoppingItemSchema.parse({
    id: 'test-row',
    name: 'Crema de leche',
    quantity: 1,
    unit: 'und',
    aisle: 'lacteos',
    store: 'exito',
    estimatedPriceCop: 6392,
    note: 'Preferir caja pequeña',
    priceSource: 'none',
  });
  const bookStub = priceBookSchema.parse({ id: 'stub', name: item.name, store: 'exito' });
  const html = renderToStaticMarkup(
    <ProductQuickSheet data={data} prefs={prefs} save={async () => true} close={() => {}} product={bookStub} row={item} />,
  );
  expect(html).toContain('value="6.392"');
  expect(html).toContain('Nombre del producto');
  expect(html).toContain('Precio estimado (COP)');
  expect(html).toContain('Pasillo');
  expect(html).toContain('Nota breve');
  expect(html).toContain('Preferir caja pequeña');
  expect(html).toContain('+ Más detalles');
  expect(html).toContain('aria-expanded="false"');
  expect(html).toContain('Borrar');
  expect(html).toContain('Guardar');
  // Advanced fields remain hidden until + Más detalles is expanded
  expect(html).not.toContain('Código PLU');
  expect(html).not.toContain('Tamaño del paquete');

  const popoverHtml = renderToStaticMarkup(
    <InlinePrice name="Crema de leche" amount={6392} priceSource="web" save={() => {}} close={() => {}} />,
  );
  expect(popoverHtml).toContain('Confirmar');
  expect(popoverHtml).toContain('6.392');
  expect(popoverHtml).toContain('Guardar precio real');
});

it('renders recipe steps and styled Camera modal without visible native file chrome', () => {
  const { data, prefs } = demo;
  const recipe = data.groups[0];
  const recipeHtml = renderToStaticMarkup(
    <RecipeDetail
      data={data}
      prefs={prefs}
      save={async () => true}
      group={recipe}
      initialTab="steps"
      edit={() => {}}
      loaded={() => {}}
    />,
  );
  expect(recipeHtml).toContain('Paso a paso');
  expect(recipeHtml).toContain('Calienta 2 litros de agua tapada');
  expect(recipeHtml).toContain('6 min');

  const scannerHtml = renderToStaticMarkup(
    <Scanner data={data} prefs={prefs} save={async () => true} show={() => {}} />,
  );
  expect(scannerHtml).toContain('Tomar foto / Subir etiqueta');
  expect(scannerHtml).toContain('class="sr-only"');
});

it('infers allowed units from product size tokens, unit, and aisle without hardcoded food lists', () => {
  expect(allowedUnitsForItem({ name: 'Pechuga de pollo', aisle: 'proteinas' })).toEqual(['und', 'paq', 'g', 'kg']);
  expect(allowedUnitsForItem({ name: 'Pasta 500 g', aisle: 'despensa' })).toEqual(['und', 'paq', 'g', 'kg']);
  expect(allowedUnitsForItem({ name: 'Crema 200 ml', aisle: 'lacteos' })).toEqual(['und', 'paq', 'ml', 'l']);
  expect(allowedUnitsForItem({ name: 'Ajo malla x3 und', aisle: 'despensa' })).toEqual(['und', 'paq']);
  expect(allowedUnitsForItem({ name: 'Producto genérico', aisle: 'despensa' })).toEqual([
    'und',
    'paq',
    'g',
    'kg',
    'ml',
    'l',
  ]);
});

it('renders CompareSheet and NutritionScanSheet cleanly', () => {
  const { data, prefs } = demo;
  const compareHtml = renderToStaticMarkup(
    <CompareSheet data={data} prefs={prefs} save={async () => true} initialA={data.book[0]} picked={() => {}} />,
  );
  expect(compareHtml).toContain('Foto de etiquetas');
  expect(compareHtml).toContain('Ejemplo: Ganador claro');
  expect(compareHtml).toContain('Tabla nutricional');

  const scanHtml = renderToStaticMarkup(
    <NutritionScanSheet data={data} prefs={prefs} save={async () => true} show={() => {}} />,
  );
  expect(scanHtml).toContain('Open Food Facts');
});

it('keeps ShoppingRow clean (max 2 lines, no PLU, no repetitive Web tag) and simplifies Groups & Budget', () => {
  const { data, prefs } = demo;
  const avocado = data.list.items[1];
  const rowHtml = renderToStaticMarkup(
    <ShoppingRow
      x={avocado}
      book={data.book}
      prefs={prefs}
      fresh={false}
      delay={0}
      selecting={false}
      selected={false}
      priceOpen={false}
      onToggleMark={() => {}}
      onEdit={() => {}}
      onTogglePrice={() => {}}
      onConfirmPrice={() => {}}
      onSwap={() => {}}
    />,
  );
  expect(rowHtml).toContain('Aguacate hass');
  expect(rowHtml).toContain('300 g');
  expect(rowHtml).toContain('$3.800');
  expect(rowHtml).toContain('$4.500');
  expect(rowHtml).not.toContain('PLU');
  expect(rowHtml).not.toContain('>Web<');

  // Groups omit $0 for unpriced groups and never show technical (caché) jargon
  const unpricedData = {
    ...data,
    groups: [
      ...data.groups,
      { id: 'unpriced', name: 'Básicos sin precio', kind: 'group' as const, items: [{ name: 'Sal', quantity: 1, unit: 'und' as const, aisle: 'despensa' as const }] },
    ],
  };
  const groupsHtml = renderToStaticMarkup(
    <Groups data={unpricedData} prefs={prefs} save={async () => true} edit={() => {}} inspect={() => {}} loaded={() => {}} />,
  );
  expect(groupsHtml).toContain('Nueva receta o grupo');
  expect(groupsHtml).toContain('Guardar lista actual');
  expect(groupsHtml).toContain('~$27.000');
  expect(groupsHtml).not.toContain('$0');
  expect(groupsHtml).not.toContain('·');

  // GroupEditor has Grupo/Receta switcher, no (caché) jargon, and steps editor for recipes
  const recipeHtml = renderToStaticMarkup(
    <GroupEditor data={data} prefs={prefs} save={async () => true} close={() => {}} group={data.groups[0]} onDelete={() => {}} />,
  );
  expect(recipeHtml).toContain('Grupo de compras');
  expect(recipeHtml).toContain('Receta');
  expect(recipeHtml).toContain('Pasos de preparación');
  expect(recipeHtml).toContain('Guardar receta');
  expect(recipeHtml).toContain('Borrar');
  expect(recipeHtml).not.toContain('caché');

  // Budget renders clean total + remaining without squashed editor
  const budgetHtml = renderToStaticMarkup(
    <Budget data={data} prefs={prefs} save={async () => true} store={false} toggle={() => {}} open={() => {}} count={0} offers={0} />,
  );
  expect(budgetHtml).toContain('$85.000');
  expect(budgetHtml).toContain('Quedan');
  expect(budgetHtml).toContain('Editar presupuesto');
});

it('shows package scope in InlinePrice and consistent line totals in ShoppingRow', () => {
  const { data, prefs } = demo;
  const lentils = shoppingItemSchema.parse({
    id: 'lentils-500g',
    name: 'lentejas',
    quantity: 500,
    unit: 'g',
    aisle: 'despensa',
    confirmedPriceCop: 3500,
    estimatedPriceCop: 3500,
    priceSource: 'store',
  });
  const lentilsPopover = renderToStaticMarkup(
    <InlinePrice
      name="lentejas"
      amount={undefined}
      quantity={500}
      itemUnit="g"
      measureLabel="500 g"
      save={() => {}}
      close={() => {}}
    />,
  );
  expect(lentilsPopover).toContain('Precio por 500 g');

  const lentilsRow = renderToStaticMarkup(
    <ShoppingRow
      x={lentils}
      book={data.book}
      prefs={prefs}
      fresh={false}
      delay={0}
      selecting={false}
      selected={false}
      priceOpen={false}
      onToggleMark={() => {}}
      onEdit={() => {}}
      onTogglePrice={() => {}}
      onConfirmPrice={() => {}}
      onSwap={() => {}}
      onDelete={() => {}}
    />,
  );
  expect(lentilsRow).toContain('$3.500');
  expect(lentilsRow).not.toContain('1.750.000');

  const twoMilks = shoppingItemSchema.parse({
    id: 'milk-2',
    name: 'leches',
    quantity: 2,
    unit: 'und',
    aisle: 'lacteos',
    confirmedPriceCop: 4500,
    estimatedPriceCop: 4500,
    priceSource: 'store',
  });
  const milksRow = renderToStaticMarkup(
    <ShoppingRow
      x={twoMilks}
      book={data.book}
      prefs={prefs}
      fresh={false}
      delay={0}
      selecting={false}
      selected={false}
      priceOpen={false}
      onToggleMark={() => {}}
      onEdit={() => {}}
      onTogglePrice={() => {}}
      onConfirmPrice={() => {}}
      onSwap={() => {}}
      onDelete={() => {}}
    />,
  );
  expect(milksRow).toContain('$9.000');
  expect(milksRow).toContain('$4.500 c/u');
});

it('extracts fenced JSON from multi-provider AI text and returns clear error for cooking Q&A without vault', async () => {
  expect(extractJsonFromAiText('```json\n{"action":"add_items","items":[]}\n```')).toEqual({
    action: 'add_items',
    items: [],
  });
  await expect(askCookingQuestion(undefined, '¿Cómo sé que ya está listo?')).rejects.toThrow(
    /Configura una llave de IA/,
  );
});

it('does not repeat step text in CookStep, shows real weights in CookMise, and renders one calm ShoppingAiNudge', () => {
  const { data, prefs } = demo;
  const recipe = data.groups[0];
  const stepHtml = renderToStaticMarkup(
    <CookStep
      step={recipe.steps![0]}
      index={0}
      total={recipe.steps!.length}
      direction={1}
      groupItems={recipe.items}
      track={recipe.tracks![0]}
      parallelSuggestion={{ step: recipe.steps![1], index: 1 }}
      onJumpToParallel={() => {}}
      onToggleDone={() => {}}
      onPrev={() => {}}
      onNext={() => {}}
      onStartTimerSeconds={() => {}}
      onOpenCustomTimer={() => {}}
      onAsk={() => {}}
    />,
  );
  // Only the current instruction and primary action should compete for attention.
  const visibleStep = stepHtml.replace(/<details[^>]*>[\s\S]*?<\/details>/g, '');
  expect(stepHtml).toContain('<details class="cook-extras">');
  expect(visibleStep).not.toContain('Mientras:');
  expect(visibleStep).not.toContain('Aviso:');
  expect(visibleStep).not.toContain('Duda');
  expect(visibleStep).toContain('Listo');
  expect(stepHtml.match(/Calienta 2 litros de agua tapada/g)).toHaveLength(1);
  expect(stepHtml).not.toContain('Paso 1 de 4');
  expect(stepHtml).toContain('6 min');
  expect(stepHtml).toContain('Mientras: Dora la pechuga');
  expect(stepHtml).toContain('¿Ves burbujas grandes y vapor?');
  expect(stepHtml).toContain('Aviso:');
  expect(stepHtml).toContain('Listo');
  expect(stepHtml).toContain('Siguiente');
  expect(stepHtml).toContain('Duda');

  const miseHtml = renderToStaticMarkup(
    <CookMise items={recipe.items} book={data.book} onStart={() => {}} onSkip={() => {}} />,
  );
  expect(miseHtml).toContain('500 g Pechuga de pollo');
  expect(miseHtml).toContain('250 g Queso campesino');
  expect(miseHtml).not.toContain('1 paq');
  expect(miseHtml).not.toContain('Saltar este paso');
  expect(miseHtml).toContain('Empezar');

  // Proactive AI nudge prioritizes budget overrun, otherwise surfaces calm cooking ideas for 3+ pending items
  const cookNudgeHtml = renderToStaticMarkup(
    <ShoppingAiNudge data={data} prefs={prefs} save={async () => true} store={false} notify={() => {}} />,
  );
  expect(cookNudgeHtml).toContain('Ver 2 ideas');

  const overBudgetData = { ...data, list: { ...data.list, budgetCop: 20000 } };
  const budgetNudgeHtml = renderToStaticMarkup(
    <ShoppingAiNudge data={overBudgetData} prefs={prefs} save={async () => true} store={false} notify={() => {}} />,
  );
  expect(budgetNudgeHtml).toContain('Ajustar con IA');
});

it('matches extracted receipt lines to cart items cleanly and keeps Scanner focused on photo first', () => {
  const { data, prefs } = demo;
  const cart = data.list.items;
  const matched = matchReceiptItemsToCart(
    [
      { name: 'PECHUGA POLLO 500G', priceCop: 14200 },
      { name: 'AGUACATE HASS UN', priceCop: 3600 },
      { name: 'BOLSA PLASTICA', priceCop: 100 },
    ],
    cart,
  );
  expect(matched[cart[0].id]).toBe(14200);
  expect(matched[cart[1].id]).toBe(3600);
  expect(Object.keys(matched)).toHaveLength(2);

  const scannerHtml = renderToStaticMarkup(
    <Scanner data={data} prefs={prefs} save={async () => true} show={() => {}} />,
  );
  expect(scannerHtml).toContain('Tomar foto / Subir etiqueta');
  expect(scannerHtml).toContain('O buscar por nombre o código EAN');
});

it('renders equipment in CookMise, troubleshooting & Me falta algo inside CookStep details, calibration in CookDone, and pantry staples in RecipeDetail', () => {
  const { data, prefs } = demo;
  const recipe = data.groups[0];

  const miseHtml = renderToStaticMarkup(
    <CookMise items={recipe.items} equipment={recipe.equipment} book={data.book} onStart={() => {}} />,
  );
  expect(miseHtml).toContain('Utensilios');
  expect(miseHtml).toContain('Olla con tapa');
  expect(miseHtml).toContain('Colador');

  const lastStepHtml = renderToStaticMarkup(
    <CookStep
      step={recipe.steps![3]}
      index={3}
      total={4}
      direction={1}
      groupItems={recipe.items}
      onPrev={() => {}}
      onNext={() => {}}
      onStartTimerSeconds={() => {}}
      onOpenSwap={() => {}}
    />,
  );
  expect(lastStepHtml).toContain('Muy espesa');
  expect(lastStepHtml).toContain('Me falta algo');
  const visibleLastStep = lastStepHtml.replace(/<details[^>]*>[\s\S]*?<\/details>/g, '');
  expect(visibleLastStep).not.toContain('Muy espesa');
  expect(visibleLastStep).not.toContain('Me falta algo');

  const doneHtml = renderToStaticMarkup(
    <CookDone
      recipeName={recipe.name}
      defaultServings={2}
      proposals={[
        {
          stepId: 's2',
          stepLabel: 'Dora la pechuga',
          currentSeconds: 240,
          suggestedSeconds: 360,
          deltaSeconds: 120,
          streak: 2,
          recommended: true,
        },
      ]}
      onFinish={() => {}}
    />,
  );
  expect(doneHtml).toContain('Sueles tardar 6 min (ahora 4 min)');
  expect(doneHtml).toContain('Nota y porciones');

  const pantryRecipe = {
    ...recipe,
    items: [
      ...recipe.items,
      { name: 'Sal', quantity: 1, unit: 'und' as const, aisle: 'despensa' as const, pantryStaple: true },
    ],
  };
  const detailHtml = renderToStaticMarkup(
    <RecipeDetail data={data} prefs={prefs} save={async () => true} group={pantryRecipe} edit={() => {}} loaded={() => {}} />,
  );
  expect(detailHtml).toContain('Básicos de despensa');
  expect(detailHtml).toContain('Utensilios');
  expect(detailHtml).toContain('Olla con tapa');
  expect(detailHtml).not.toContain('·');
});
