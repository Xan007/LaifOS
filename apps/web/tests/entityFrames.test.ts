import { it, expect } from 'vitest';
import { inspectFrames } from '../src/features/entities/sprite';
const clip = { frameCount: 5, frameWidth: 2, frameHeight: 3 };
it('skips transparent animations so another drawing can be used', () => {
  const rgba = new Uint8ClampedArray(120);
  rgba[3] = 1;
  expect(inspectFrames(rgba, clip)).toBeUndefined();
});
it('holds the first or previous visible frame across gaps without editing the source', () => {
  const rgba = new Uint8ClampedArray(120);
  rgba[2 * 4 + 3] = 255;
  rgba[(10 + 7) * 4 + 3] = 255;
  const original = rgba.slice();
  expect(inspectFrames(rgba, clip)).toEqual({ frames: [1, 1, 1, 3, 3], margin: 1, headroom: 1 / 3 });
  expect(rgba).toEqual(original);
});
it('preserves timing and the lowest visible pixel of a complete strip', () => {
  const rgba = new Uint8ClampedArray(120).fill(255);
  expect(inspectFrames(rgba, clip)).toEqual({ frames: [0, 1, 2, 3, 4], margin: 0, headroom: 0 });
});
