import { getWeekBounds, shiftCivilDate } from '@laifos/core';
import { civil, local } from '../../schedule/calendar';
import { Habit, Mark } from '../types';
import { dayKey, getTodayWeekdayIndex } from '../dates';

function sampleWeek(...marks: (Mark | null)[]): Habit['log'] {
  const today = getTodayWeekdayIndex();
  return Object.fromEntries(
    marks.flatMap((mark, i) => (mark && i < today ? [[dayKey(i - today), [mark]]] : [])),
  );
}

function keyFromCivil(day: string): string {
  return local(day).toDateString();
}

function buildCalisthenicsLog(): Habit['log'] {
  const todayCivil = civil();
  const bounds = getWeekBounds(todayCivil);
  const log: Habit['log'] = {};

  // Place 2 leaves in the current week (strictly before today when possible) so quota reads "2 de 3 esta semana".
  const weekSlots = bounds.dayOfWeek >= 3 ? [0, 2] : bounds.dayOfWeek >= 1 ? [0, bounds.dayOfWeek - 1] : [0];
  const uniqueSlots = [...new Set(weekSlots)];
  for (const offset of uniqueSlots) {
    const d = shiftCivilDate(bounds.weekStart, offset);
    if (d <= todayCivil) log[keyFromCivil(d)] = [offset === 2 ? 'minimal' : 'pos'];
  }

  // Fill prior weeks so total history has 36 leaves (mature canopy + preserves test invariants).
  let needed = 36 - Object.keys(log).length;
  for (let i = 0; i < needed; i += 1) {
    const d = shiftCivilDate(bounds.prevWeekEnd, -i);
    log[keyFromCivil(d)] = [i % 4 === 0 ? 'minimal' : 'pos'];
  }
  return log;
}

function buildSunlightDemo() {
  const todayCivil = civil();
  const bounds = getWeekBounds(todayCivil);
  const oldestBurnedCivil = shiftCivilDate(bounds.prevWeekStart, -10);
  const log: Habit['log'] = {};

  // Prior leaves across earlier weeks (9 leaves so structural stage stays "Árbol joven" after 1 leaf burns).
  const priorOffsets = [-10, -9, -7, -5, -4, -2, -1];
  for (const offset of priorOffsets) {
    log[keyFromCivil(shiftCivilDate(bounds.prevWeekStart, offset))] = [offset % 3 === 0 ? 'minimal' : 'pos'];
  }
  // Previous closed week: 2 of 4 completed (missed quota -> 1 old leaf burned).
  log[keyFromCivil(bounds.prevWeekStart)] = ['pos'];
  log[keyFromCivil(shiftCivilDate(bounds.prevWeekStart, 3))] = ['minimal'];
  // Current week: 2 leaves so far.
  if (bounds.dayOfWeek >= 1) log[keyFromCivil(bounds.weekStart)] = ['pos'];
  if (bounds.dayOfWeek >= 3) log[keyFromCivil(shiftCivilDate(bounds.weekStart, 2))] = ['pos'];

  return {
    log,
    lastQuotaCheckWeek: bounds.prevWeekStart,
    burnedLeaves: [
      {
        id: `burn-${bounds.prevWeekStart}-${oldestBurnedCivil}`,
        weekStart: bounds.prevWeekStart,
        burnedDate: oldestBurnedCivil,
        burnedAt: new Date(Date.now() - 18 * 3_600_000).toISOString(),
        completed: 2,
        target: 4,
        reason: 'Cerró la semana sin completar (2 de 4): cayó 1 hoja vieja. Tu árbol sigue firme.',
      },
    ],
  };
}

const sunlight = buildSunlightDemo();

export const INITIAL_HABITS: Habit[] = [
  {
    id: 'h1',
    species: 'oak',
    label: 'Calistenia',
    kind: 'positive',
    rhythm: 'weekly',
    days: [0, 2, 4],
    weeklyTarget: 3,
    linkedTraining: { mode: 'any' },
    reminder: '18:00',
    pinnedInHoy: true,
    paused: false,
    successDefinition: 'Sesión completa de fuerza o movilidad',
    minimalDefinition: '10 minutos de movilidad o 2 series cortas',
    contextNote: 'Entreno en casa con barra y suelo',
    whyWant: ['Sentirme fuerte y con la cabeza despejada', 'Cuidar mi espalda después de trabajar frente al PC'],
    whyAvoid: ['Pasar toda la semana rígido y sin mover el cuerpo'],
    log: buildCalisthenicsLog(),
    roots: [
      { id: 'r1', kind: 'friction', text: 'Me da pereza empezar cuando llego cansado', status: 'crossed', createdAt: new Date().toISOString() },
      { id: 'r2', kind: 'experiment', text: 'Dejar la colchoneta lista antes de terminar el trabajo', status: 'active', parentId: 'r1', createdAt: new Date().toISOString() },
      { id: 'r3', kind: 'experiment', text: 'Hacer solo el calentamiento de 5 minutos y ver cómo me siento', status: 'working', parentId: 'r1', createdAt: new Date().toISOString() },
    ],
  },
  {
    id: 'h2',
    species: 'cherry',
    fullLeafHue: 355,
    minimalLeafHue: 45,
    label: 'Salir un rato a la luz',
    kind: 'positive',
    rhythm: 'weekly',
    days: [0, 2, 4, 6],
    weeklyTarget: 4,
    reminder: '15:00',
    pinnedInHoy: true,
    paused: false,
    successDefinition: 'Caminar 15 minutos con luz natural',
    minimalDefinition: 'Salir al balcón o a la esquina 5 minutos',
    log: sunlight.log,
    burnedLeaves: sunlight.burnedLeaves,
    lastQuotaCheckWeek: sunlight.lastQuotaCheckWeek,
  },
  {
    id: 'h3',
    species: 'olive',
    fullLeafHue: 124,
    minimalLeafHue: 86,
    label: 'Tomar agua',
    kind: 'positive',
    rhythm: 'weekly',
    days: [0, 1, 2, 3, 4],
    weeklyTarget: 5,
    reminder: '09:00',
    pinnedInHoy: true,
    paused: false,
    successDefinition: 'Un vaso con cada comida',
    minimalDefinition: 'Un vaso al despertar',
    log: sampleWeek('pos', 'pos', 'minimal', 'pos', null, null, null),
  },
  {
    id: 'h4',
    species: 'willow',
    fullLeafHue: 40,
    minimalLeafHue: 85,
    label: 'Comer bien / Chatarra',
    kind: 'dual',
    positiveLabel: 'Comida casera',
    negativeLabel: 'Chatarra',
    rhythm: 'free',
    days: [],
    weeklyTarget: null,
    pinnedInHoy: false,
    paused: false,
    log: sampleWeek(null, 'pos', null, 'neg', 'pos', null, null),
  },
  {
    id: 'h5',
    label: 'Leer 10 páginas',
    kind: 'positive',
    rhythm: 'weekly',
    days: [0, 1, 2, 3, 4],
    weeklyTarget: 5,
    pinnedInHoy: false,
    paused: true,
    log: sampleWeek(null, null, null, null, null, null, null),
  },
];
