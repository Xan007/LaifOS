import type { StarterState } from './starter-entities.ts';
import { face, type Pencil } from './doodle-strokes.ts';

// Half-width, height, lift, sideways pull at the crown.
const poses: Record<StarterState, number[][]> = {
  idle: [
    [72, 123],
    [70, 129],
    [73, 120],
    [76, 114],
  ],
  walk: [
    [82, 95, 0, 8],
    [59, 144, 25, 29],
    [86, 88, 0, 15],
    [73, 118, 0, -5],
  ],
  happy: [
    [80, 102],
    [63, 144, 16],
    [68, 132, 32],
    [75, 113, 9],
  ],
  sleep: [
    [91, 65],
    [89, 69],
    [92, 64],
    [94, 59],
  ],
};
export function mote(p: Pencil, s: StarterState, i: number) {
  const [w, h, lift = 0, pull = 0] = poses[s][i];
  const bottom = 231 - lift;
  const draw = p.pen(p.body, 10, 126, bottom - h * 0.5);
  const outline = [
    [-0.12, 1],
    [0.19, 0.99],
    [0.44, 0.92],
    [0.68, 0.78],
    [0.8, 0.62],
    [0.95, 0.46],
    [1, 0.27],
    [0.95, 0.14],
    [0.78, 0.05],
    [0.5, 0.01],
    [0.17, 0],
    [-0.19, 0.01],
    [-0.51, 0.025],
    [-0.8, 0.09],
    [-0.98, 0.21],
    [-1, 0.38],
    [-0.91, 0.58],
    [-0.8, 0.76],
    [-0.59, 0.91],
    [-0.34, 0.98],
    [-0.1, 1],
  ];
  draw(...outline.flatMap(([u, v]) => [w * u + pull * v, h * (0.5 - v)]));
  face(p, s, i, 126 + pull * 0.55, bottom - h * 0.55, -pull * 0.006, true);
}
