import type { StarterState } from './starter-entities.ts';
import { face, type Pencil } from './doodle-strokes.ts';

export function trazos(p: Pencil, s: StarterState, i: number) {
  const beat = [0, 1, 0, -1][i],
    swing = [1, 0, -1, 0][i];
  const draw = p.pen(p.body);
  const lift = s === 'happy' ? [0, 12, 23, 9][i] : s === 'walk' ? (i % 2) * 9 : beat * 3;
  const sleeping = s === 'sleep';
  const y = (sleeping ? 137 : 87) - lift;
  const tilt = sleeping ? 0.31 : s === 'walk' ? swing * 0.11 : -0.04 + beat * 0.04;
  const x = sleeping ? 105 : 126 + beat * 2;
  const head = p.pen(p.body, 9, x, y, tilt);
  head(
    -9,
    -44,
    9,
    -46,
    26,
    -41,
    41,
    -30,
    48,
    -15,
    49,
    2,
    44,
    21,
    33,
    35,
    18,
    42,
    0,
    45,
    -19,
    44,
    -36,
    35,
    -47,
    20,
    -50,
    2,
    -47,
    -16,
    -38,
    -31,
    -23,
    -41,
    -7,
    -44,
  );
  face(p, s, i, x, y + 2, tilt);
  const shoulder = y + 60,
    hip = sleeping ? 218 : 180 - lift;
  draw(126, y + 45, 127, shoulder, 123, hip - 12, 126, hip);
  const arm = p.pen(p.body, 9, 126, shoulder);
  const leg = p.pen(p.body, 9, 126, hip);
  if (sleeping) {
    leg(0, 0, 21, 12, 45, 14, 48, 6 + beat * 3);
    leg(0, 0, -22, 9, -44, 10, -46, 3 - beat * 3);
    arm(0, 0, -21, 13, -36, 20);
    arm(0, 0, 18, 16, 33, 17);
    return;
  }
  if (s === 'walk') {
    for (const side of [-1, 1]) {
      const stride = swing * side;
      if (stride) arm(0, 0, -stride * 24, 17, -stride * 49, 22 + side * 6);
      else arm(0, 0, side * 16, 17, side * 20, 33 + beat * side * 5);
      leg(0, 0, side * 11 + stride * 21, 24, side * 14 + stride * 43, 51 - Math.max(0, side * beat) * 17);
    }
    return;
  }
  const reach = s === 'happy' ? 51 : 51 + lift;
  leg(0, 0, -13, 23, -24, reach);
  leg(0, 0, 12, 25, 28, reach - 1);
  if (s === 'happy') {
    arm(0, 0, -37, -6, -65, -31 - lift * 0.5);
    arm(0, 0, 39, -8, 67, -34 - lift * 0.5);
    const ray = p.pen(p.ink, 6, x, y);
    ray(-49, -37, -62, -49);
    ray(45, -40, 57, -51);
  } else {
    arm(0, 0, -16, 17, -34, 31 + beat * 2);
    arm(0, 0, 19, 20, 34, 29 - beat * 2);
  }
}
