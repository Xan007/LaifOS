import { base, canvas, context, photo } from './canvas';
import type { Base } from './types';

function colorDistance(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function detectBorderColor(data: Uint8ClampedArray, w: number, h: number): [number, number, number] | null {
  const samples: [number, number, number][] = [];
  const step = Math.max(1, Math.floor(w / 16));
  const pushPixel = (x: number, y: number) => {
    const idx = (y * w + x) * 4;
    if (data[idx + 3] > 200) {
      samples.push([data[idx], data[idx + 1], data[idx + 2]]);
    }
  };

  for (let x = 0; x < w; x += step) {
    pushPixel(x, 0);
    pushPixel(x, h - 1);
  }
  for (let y = 0; y < h; y += step) {
    pushPixel(0, y);
    pushPixel(w - 1, y);
  }

  if (samples.length === 0) return null;

  // Quantize into buckets of 16 to find the most frequent solid border color.
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();
  for (const [r, g, b] of samples) {
    const key = `${r >> 4},${g >> 4},${b >> 4}`;
    const entry = buckets.get(key) ?? { count: 0, r: 0, g: 0, b: 0 };
    entry.count++;
    entry.r += r;
    entry.g += g;
    entry.b += b;
    buckets.set(key, entry);
  }

  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const entry of buckets.values()) {
    if (!best || entry.count > best.count) best = entry;
  }
  if (!best) return null;
  return [
    Math.round(best.r / best.count),
    Math.round(best.g / best.count),
    Math.round(best.b / best.count),
  ];
}

/**
 * Removes the solid background connected to the outer edges of a Base layer
 * (white, off-white, or any dominant corner color) while preserving inner details.
 * Uses Euclidean RGB distance + soft edge feathering to minimize jagged halos.
 */
export function removeBackgroundFromBase(source: Base, tolerance = 38): Base {
  const rendered = photo(source);
  const ctx = context(rendered);
  const w = rendered.width;
  const h = rendered.height;
  const imageData = ctx.getImageData(0, 0, w, h);
  const data = imageData.data;

  const target = detectBorderColor(data, w, h);
  if (!target) return source;
  const [tr, tg, tb] = target;
  const feather = Math.max(12, Math.round(tolerance * 0.45));
  const softLimit = tolerance + feather;

  const visited = new Uint8Array(w * h);
  const removed = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const tryEnqueue = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return;
    const p = y * w + x;
    if (visited[p]) return;
    visited[p] = 1;
    const idx = p * 4;
    if (data[idx + 3] === 0) {
      queue[tail++] = p;
      return;
    }
    const dist = colorDistance(data[idx], data[idx + 1], data[idx + 2], tr, tg, tb);
    if (dist <= tolerance) {
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < w; x++) {
    tryEnqueue(x, 0);
    tryEnqueue(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryEnqueue(0, y);
    tryEnqueue(w - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    removed[p] = 1;
    data[p * 4 + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    tryEnqueue(x - 1, y);
    tryEnqueue(x + 1, y);
    tryEnqueue(x, y - 1);
    tryEnqueue(x, y + 1);
  }

  // Soft feather pass on pixels directly touching the removed background.
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      if (removed[p]) continue;
      if (!removed[p - 1] && !removed[p + 1] && !removed[p - w] && !removed[p + w]) continue;
      const idx = p * 4;
      const alpha = data[idx + 3];
      if (alpha === 0) continue;
      const dist = colorDistance(data[idx], data[idx + 1], data[idx + 2], tr, tg, tb);
      if (dist <= softLimit) {
        const factor = (dist - tolerance) / feather;
        data[idx + 3] = Math.round(alpha * Math.max(0, Math.min(1, factor)));
      }
    }
  }

  const out = canvas(w);
  context(out).putImageData(imageData, 0, 0);
  return base(out);
}
