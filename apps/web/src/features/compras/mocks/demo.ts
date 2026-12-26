import {
  activeId,
  priceBookSchema,
  shoppingItemSchema,
  incomingSchema,
  recordPrice,
  shoppingPreferencesSchema,
} from '@laifos/core';
import type { Data, Promo, Parcel } from '../types';
const book = ['Pechuga de pollo', 'Aguacate hass', 'Arroz integral', 'Queso campesino', 'Pan tajado'].map(
  (name, i) => {
    const p = priceBookSchema.parse({
      id: String(i),
      name,
      plu: i === 1 ? '210488' : undefined,
      listPriceCop: i === 1 ? 4500 : undefined,
      unit: 'g',
      packageSize: [500, 300, 1000, 250, 400][i],
      aisle: ['proteinas', 'frutas_verduras', 'despensa', 'lacteos', 'panaderia'][i],
      nutrition: {
        source: 'manual',
        updatedAt: new Date().toISOString(),
        sodiumMgPer100g: [65, 7, 3, 430, 240][i],
        healthVerdict: ['good', 'good', 'good', 'avoid', 'watch'][i],
      },
    });
    const web = recordPrice(p, [14900, 3800, 7100, 12500, 8200][i], 'web');
    return i % 2 ? web : recordPrice(web, web.onlinePriceCop! - 400, 'store');
  },
);
const items = book.map((p) =>
  shoppingItemSchema.parse({
    ...p,
    unit: 'paq',
    priceBookId: p.id,
    estimatedPriceCop: p.confirmedStorePriceCop ?? p.onlinePriceCop,
    confirmedPriceCop: p.confirmedStorePriceCop,
    priceSource: p.confirmedStorePriceCop ? 'store' : 'web',
    inCart: p.id === '0',
    groupId: p.id === '0' || p.id === '3' ? 'alfredo' : undefined,
    groupName: p.id === '0' || p.id === '3' ? 'Pasta Alfredo' : undefined,
    note: p.id === '1' ? 'Escoger dos medianos firmes o maduro para hoy' : undefined,
    lowSodiumSwap: p.id === '3' ? 'Queso fresco sin sal' : undefined,
  }),
);
export const demo: {
  data: Data;
  parcels: Parcel[];
  promos: Promo[];
  prefs: ReturnType<typeof shoppingPreferencesSchema.parse>;
} = {
  data: {
    book,
    list: { id: activeId, items, budgetCop: 85000 },
    groups: [
      {
        id: 'alfredo',
        name: 'Pasta Alfredo',
        kind: 'recipe',
        servings: 2,
        prepMinutes: 25,
        notes: 'Usa queso fresco o parmesano medido si cuidas el sodio.',
        steps: [
          { id: 's1', text: 'Hierve agua y cocina la pasta al dente.', durationMinutes: 10 },
          { id: 's2', text: 'Dora la pechuga en cubos con ajo y pimienta.', durationMinutes: 8 },
          { id: 's3', text: 'Mezcla la crema con el queso y un chorrito de agua de cocción.', durationMinutes: 4, tip: 'Fuego bajo para que no se corte.' },
        ],
        items: [items[0], items[3]],
      },
      { id: 'breakfast', name: 'Desayunos', kind: 'group', items: items.slice(3) },
      { id: 'week', name: 'Mercado semanal', kind: 'group', items: items.slice(0, 3) },
    ],
  },
  parcels: [
    {
      id: 'demo',
      payload: incomingSchema.parse({
        action: 'add_items',
        items: [
          { name: 'Huevos', quantity: 6, aisle: 'proteinas' },
          { name: 'Tomate', aisle: 'frutas_verduras' },
        ],
      }),
    },
  ],
  promos: [{ title: '15% en frutas y verduras', categories: ['frutas_verduras'], sourceChannel: 'Ejemplo' }],
  prefs: shoppingPreferencesSchema.parse({}),
};
