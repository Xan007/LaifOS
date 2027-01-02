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
        activeMinutes: 10,
        cookMinutes: 15,
        effort: 'normal',
        mealType: 'dinner',
        equipment: ['Olla con tapa', 'Sartén amplia', 'Colador'],
        notes: 'Usa queso fresco o parmesano medido si cuidas el sodio.',
        tracks: [
          { id: 'olla', label: 'Olla', color: 'sky' },
          { id: 'sarten', label: 'Sartén', color: 'amber' },
        ],
        steps: [
          {
            id: 's1',
            scene: { action: 'boil', food: 'water', pace: 'brisk' },
            title: 'Pon agua a hervir',
            text: 'Calienta 2 litros de agua tapada hasta que hierva.',
            track: 'olla',
            kind: 'passive',
            heat: 'alto',
            timerLabel: 'Agua hirviendo',
            durationMinutes: 6,
            smartExtendSeconds: 120,
            parallelWith: ['s2'],
            visualCue: '¿Ves burbujas grandes y vapor?',
            reminders: [
              { id: 'r-water', beforeEndSeconds: 60, message: 'Ya casi hierve el agua, ten lista la pasta.', speak: true },
            ],
          },
          {
            id: 's2',
            scene: { action: 'sear', food: 'chicken', finish: 'golden' },
            title: 'Dora la pechuga',
            text: 'Dora los cubos de pechuga 4 min por lado con ajo y pimienta.',
            track: 'sarten',
            kind: 'active',
            heat: 'medio',
            rounds: 2,
            roundLabel: 'Lado',
            timerLabel: 'Pollo en sartén',
            durationMinutes: 4,
            smartExtendSeconds: 60,
            visualCue: 'Cubos dorados por fuera y blancos por dentro sin jugo rosado.',
            tip: 'No muevas el pollo los primeros 2 minutos para que dore bien.',
          },
          {
            id: 's3',
            scene: { action: 'mix', vessel: 'pot', food: 'pasta', finish: 'bubbling' },
            title: 'Cocina la pasta al dente',
            text: 'Echa la pasta y revuelve el primer minuto.',
            track: 'olla',
            kind: 'passive',
            heat: 'alto',
            dependsOn: ['s1'],
            timerLabel: 'Pasta al dente',
            durationMinutes: 9,
            smartExtendSeconds: 120,
            parallelWith: ['s4'],
            visualCue: 'Firme al morder, sin centro blanco crudo.',
            reminders: [
              { id: 'r-stir', atSeconds: 180, message: 'Revuelve la pasta y separa una taza de agua de cocción.', speak: true },
              { id: 'r-taste', beforeEndSeconds: 120, message: 'Prueba un fideo para verificar el punto al dente.', speak: true },
            ],
          },
          {
            id: 's4',
            scene: {
              action: 'pour', food: 'milk', vessel: 'pan', hand: 'left', seconds: 2.8,
              then: [
                { action: 'mix', vessel: 'pan', food: 'milk', pace: 'gentle', hand: 'left', seconds: 4,
                  layers: [{ object: 'cheese', frames: [
                    { x: 39, y: 0, size: .7 }, { x: 45, y: 12, turn: 25, size: .65 },
                    { x: 49, y: 58, turn: 65, size: .48 }, { x: 50, y: 58, size: .25, opacity: 0 },
                  ] }] },
              ],
            },
            title: 'Salsa cremosa y unión',
            text: 'Mezcla la crema con el queso y un chorrito de agua de cocción.',
            track: 'sarten',
            kind: 'active',
            heat: 'bajo',
            dependsOn: ['s2'],
            durationMinutes: 4,
            smartExtendSeconds: 60,
            tip: 'Fuego bajo para que no se corte la salsa.',
            visualCue: 'Salsa brillante que cubre el dorso de la cuchara sin hervir fuerte.',
            troubleshooting: [
              { issue: 'Muy espesa', fix: 'Agrega 2 cdas de agua de la pasta y mezcla a fuego bajo.' },
              { issue: 'Se corta', fix: 'Retira del fuego un minuto y revuelve vigoroso con queso frío.' },
            ],
          },
        ],
        items: [
          {
            ...items[0],
            id: 'pollo',
            substitutions: [
              { name: 'Pavo en cubos', note: 'Mismo tiempo de cocción.' },
              { name: 'Garbanzos cocidos', note: 'Solo dora 2 min.', durationDeltaSeconds: -120 },
            ],
          },
          {
            ...items[3],
            id: 'queso',
            substitutions: [
              { name: 'Queso fresco sin sal', note: 'Opción baja en sodio.', lowSodium: true },
            ],
          },
        ],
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
