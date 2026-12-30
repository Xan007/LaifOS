import type { Habit } from './types';

export type Species = NonNullable<Habit['species']>;
export const species = {
  oak: { name: 'Roble', width: 1.06, rise: 0.94, bend: 6, weight: 1.12, hue: 58 },
  willow: { name: 'Sauce', width: 1.04, rise: 0.96, bend: -8, weight: 0.88, hue: 78 },
  cherry: { name: 'Cerezo', width: 1.08, rise: 0.86, bend: 14, weight: 0.94, hue: 34 },
  olive: { name: 'Olivo', width: 1.03, rise: 0.8, bend: -15, weight: 1.18, hue: 76 },
  cypress: { name: 'Ciprés', width: 0.45, rise: 1.18, bend: 2, weight: 0.81, hue: 54 },
  poplar: { name: 'Álamo', width: 0.64, rise: 1.14, bend: 0, weight: 0.78, hue: 70 },
};

export interface LeafPalette {
  name: string;
  full: number;
  minimal: number;
}

export const LEAF_PALETTES: readonly LeafPalette[] = [
  { name: 'Bosque', full: 148, minimal: 86 },
  { name: 'Laguna', full: 198, minimal: 140 },
  { name: 'Cielo', full: 235, minimal: 190 },
  { name: 'Lavanda', full: 305, minimal: 255 },
  { name: 'Cerezo', full: 355, minimal: 45 },
  { name: 'Otoño', full: 40, minimal: 85 },
];

export function defaultPaletteFor(kind: Species): readonly [number, number] {
  return kind === 'cherry' ? [355, 45] : [148, 86];
}

export function leafHues(habit: Pick<Habit, 'fullLeafHue' | 'minimalLeafHue'> | undefined, kind: Species): [number, number] {
  const [full, minimal] = defaultPaletteFor(kind);
  return [habit?.fullLeafHue ?? full, habit?.minimalLeafHue ?? minimal];
}

export { habitSpecies as speciesFor } from '@laifos/core';

// Local coordinates place the petiole at the origin, including during drag.
export function blade(kind: Species, variant: number) {
  const bend = [-1, 0, 1][variant % 3] ?? 0;
  switch (kind) {
    case 'oak':
      return 'M0 1 C-2 -2 -8 -1 -7 -6 Q-3 -8 -8 -9 C-13 -12 -10 -17 -6 -15 Q-4 -14 -6 -18 C-8 -22 -3 -21 '+bend+' -26 C5 -23 7 -20 5 -17 Q3 -14 7 -16 C12 -17 12 -11 7 -9 Q4 -8 7 -6 C8 -3 3 -3 0 1Z';
    case 'willow':
      return 'M0 1 C-6 -9 -2 -23 '+(4+bend*2)+' -31 C1 -22 7 -12 0 1Z';
    case 'cherry':
      return 'M0 1 C-5 0 -9 -4 -9 -10 L-10 -10 Q-9 -15 -6 -18 L-7 -18 Q-3 -21 '+bend+' -27 Q3 -22 7 -19 L6 -18 Q10 -15 10 -11 L9 -11 C10 -5 5 -2 0 1Z';
    case 'olive':
      return 'M0 1 C-7 -4 -7 -17 '+(1+bend)+' -26 C7 -19 7 -6 0 1Z';
    case 'cypress':
      return 'M0 1 Q-6 -3 -7 -10 Q-6 -12 -3 -8 Q-6 -13 -5 -18 Q-4 -19 -2 -15 Q-2 -23 '+bend+' -27 Q3 -23 2 -14 Q6 -20 6 -16 Q6 -11 3 -8 Q8 -13 7 -8 Q6 -4 0 1Z';
    case 'poplar':
      return 'M0 1 C-4 0 -12 1 -10 -9 C-9 -15 -3 -16 '+bend+' -25 C3 -17 10 -15 10 -8 C12 -1 4 0 0 1Z';
  }
}

export function veinPath(kind: Species) {
  if (kind === 'willow') return 'M0 0 Q0 -13 2 -24 Q2 -10 0 0Z';
  if (kind === 'cypress') return 'M0 0 L-1 -10 L0 -20 L1 -8Z';
  if (kind === 'olive') return 'M0 0 Q-1 -12 1 -21 Q2 -10 0 0Z';
  return 'M0 0 Q-2 -10 0 -21 Q2 -11 0 0Z';
}
