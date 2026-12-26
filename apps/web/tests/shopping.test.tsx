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
  expect(recipeHtml).toContain('Hierve agua y cocina la pasta al dente.');
  expect(recipeHtml).toContain('10 min');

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
