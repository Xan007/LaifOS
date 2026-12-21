import { z } from 'zod';
import type { StarterState } from './starter-entities.ts';

const coordinate = z.number().min(0).max(256);
const stroke = z.object({
  size: z.number().positive(),
  points: z.array(z.tuple([coordinate, coordinate, z.number().min(0).max(1)])).min(2),
});
export const DoodleFrame = z.object({ body: z.array(stroke).nonempty(), ink: z.array(stroke).nonempty() });
export type Stroke = z.infer<typeof stroke>;
export type Pen = (...coords: number[]) => void;

export function pencil(seed: number) {
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const body: Stroke[] = [],
    ink: Stroke[] = [];
  function pen(layer: Stroke[], size = 9, x = 0, y = 0, tilt = 0): Pen {
    return (...coords) => {
      const points: Stroke['points'] = [];
      const wobble = 1 + random() * 1.5;
      for (let i = 0; i < coords.length; i += 2) {
        const u = coords[i],
          v = coords[i + 1];
        points.push([
          x + u - tilt * v + (2 * random() - 1) * wobble,
          y + v + tilt * u + (2 * random() - 1) * wobble,
          0.36 + random() * 0.31,
        ]);
      }
      // Round long contours without straightening the small changes in pressure.
      if (points.length >= 7) {
        const rounded = [points[0]];
        for (let n = 1; n < points.length; n++) {
          const [x, y, a] = points[n - 1],
            [u, v, b] = points[n];
          for (const t of [0.24, 0.76]) rounded.push([x + (u - x) * t, y + (v - y) * t, a + (b - a) * t]);
        }
        rounded.push(points[points.length - 1]);
        layer.push({ size, points: rounded });
      } else layer.push({ size, points });
    };
  }
  return { body, ink, pen };
}
export type Pencil = ReturnType<typeof pencil>;

export function face(
  p: Pencil,
  state: StarterState,
  i: number,
  x: number,
  y: number,
  tilt = 0,
  small = false,
) {
  const line = p.pen(p.ink, 7, x, y, tilt);
  const dot = p.pen(p.ink, 11, x, y, tilt);
  for (const a of [-17, 16]) {
    if (state === 'sleep') line(a - 6, -3, a - 3, 2, a + 2, 3, a + 6, -2);
    else if (state === 'idle' && i === 2) line(a - 5, 1, a + 5, 0);
    else if (state === 'happy') {
      line(a - 7, 1, a - 4, -5, a, -7, a + 4, -5, a + 6, 0);
      if (small) line(a * 1.75, 6, a * 1.75 - 4, 12);
    } else dot(a, -2, a + 0.5, 1);
  }
  const w = small ? 7 : 13;
  line(-w, 13, -w * 0.55, 18, 0, 19, w * 0.55, 18, w, 12);
  if (state === 'sleep') {
    const z = p.pen(p.ink, 6, 174 + 4 * i, (small ? 135 : 106) - 11 * i);
    z(0, 0, 17, -2, 2, 17, 19, 15);
  }
}
