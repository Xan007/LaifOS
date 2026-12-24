import { it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { calendar, mergeGroupsIntoShoppingList, priceBookSchema, shoppingItemSchema } from '@laifos/core';
import { demo } from '../src/features/compras/mocks/demo';
import { GroupEditor } from '../src/features/compras/Groups';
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

it('preloads web and store prices in ProductQuickSheet and renders 1-tap confirm in InlinePrice', () => {
  const { data, prefs } = demo;
  const item = shoppingItemSchema.parse({
    id: 'test-row',
    name: 'Crema de leche',
    quantity: 1,
    unit: 'und',
    aisle: 'lacteos',
    store: 'exito',
    estimatedPriceCop: 6392,
    priceSource: 'none',
  });
  const bookStub = priceBookSchema.parse({ id: 'stub', name: item.name, store: 'exito' });
  const html = renderToStaticMarkup(
    <ProductQuickSheet data={data} prefs={prefs} save={async () => true} close={() => {}} product={bookStub} row={item} />,
  );
  expect(html).toContain('value="6392"');
  expect(html).toContain('Ej. 500');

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
