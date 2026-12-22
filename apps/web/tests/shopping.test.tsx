import { it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { calendar, mergeGroupsIntoShoppingList } from '@laifos/core';
import { demo } from '../src/features/compras/mocks/demo';
import { GroupEditor } from '../src/features/compras/Groups';
import { Inbox, Offers } from '../src/features/compras/Panels';
import { groupPromos, measure, fromBook } from '../src/features/compras/presentation';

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
  const group = data.groups[0];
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
