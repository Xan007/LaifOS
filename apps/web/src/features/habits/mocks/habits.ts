import { Habit, Mark } from '../types';
import { dayKey, getTodayWeekdayIndex } from '../dates';

function sampleWeek(...marks: (Mark | null)[]): Habit['log'] {
  const today = getTodayWeekdayIndex();
  return Object.fromEntries(
    marks.flatMap((mark, i) => (mark && i < today ? [[dayKey(i - today), [mark]]] : [])),
  );
}

export const INITIAL_HABITS: Habit[] = [
  {
    id: 'h1',
    species: 'oak',
    label: 'Tomar agua',
    kind: 'positive',
    rhythm: 'weekly',
    days: [0, 1, 2, 3, 4, 5, 6],
    reminder: '09:00',
    pinnedInHoy: true,
    paused: false,
    successDefinition: 'Un vaso con cada comida',
    minimalDefinition: 'Un vaso al despertar',
    contextNote: 'Trabajo frente al PC casi todo el día',
    whyWant: ['Sentirme con la mente más despejada y menos dolor de cabeza', 'Cuidar mi energía durante la tarde'],
    whyAvoid: ['Llegar a la noche agotado y darme cuenta de que casi no tomé agua'],
    log: Object.fromEntries(Array.from({ length: 36 }, (_, i) =>
      [dayKey(-i - 1), [i % 4 === 0 ? 'minimal' : 'pos']])),
    roots: [
      { id: 'r1', kind: 'friction', text: 'Se me olvida mientras trabajo', status: 'crossed', createdAt: new Date().toISOString() },
      { id: 'r2', kind: 'experiment', text: 'Dejar un vaso junto al teclado', status: 'active', parentId: 'r1', createdAt: new Date().toISOString() },
      { id: 'r3', kind: 'experiment', text: 'Llenar el termo apenas me levanto', status: 'working', parentId: 'r1', createdAt: new Date().toISOString() },
    ],
  },
  {
    id: 'h2', species: 'cherry', fullLeafHue: 355, minimalLeafHue: 45,
    label: 'Salir un rato a la luz',
    kind: 'positive',
    rhythm: 'weekly',
    days: [0, 2, 4, 5, 6],
    reminder: '15:00',
    pinnedInHoy: true,
    paused: false,
    log: sampleWeek('pos', null, 'pos', null, null, null, null),
  },
  {
    id: 'h3', species: 'willow', fullLeafHue: 40, minimalLeafHue: 85,
    label: 'Comer bien / Chatarra',
    kind: 'dual',
    positiveLabel: 'Comida casera',
    negativeLabel: 'Chatarra',
    rhythm: 'free',
    days: [],
    pinnedInHoy: true,
    paused: false,
    log: sampleWeek(null, 'pos', null, 'neg', 'pos', null, null),
  },
  {
    id: 'h4',
    species: 'poplar',
    label: 'Scroll sin rumbo',
    kind: 'negative',
    rhythm: 'free',
    days: [],
    pinnedInHoy: false,
    paused: false,
    log: sampleWeek(null, null, 'neg', null, null, null, null),
  },
  {
    id: 'h5',
    label: 'Leer 10 páginas',
    kind: 'positive',
    rhythm: 'weekly',
    days: [0, 1, 2, 3, 4],
    pinnedInHoy: false,
    paused: true,
    log: sampleWeek(null, null, null, null, null, null, null),
  },
];
