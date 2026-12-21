import { getStroke } from 'perfect-freehand';
import type { Art, Base, Layer, Frame } from './types';
export function canvas(width = 256) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = 256;
  return c;
}
export function context(c: Layer) {
  return c.getContext('2d')!;
}
export function copy(image: Layer, flip = false) {
  const c = canvas(),
    ctx = context(c);
  if (flip) {
    ctx.translate(256, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(image, 0, 0);
  return c;
}
export function base(image: Layer): Base {
  return { image, x: 0, y: 0, angle: 0, zoom: 1 };
}
export function frame(art: Art = { ink: canvas(), linked: false }): Frame {
  return { art, past: [], future: [] };
}
export function photo(b?: Base) {
  const c = canvas();
  if (b) {
    const ctx = context(c);
    ctx.translate(128 + b.x, 128 + b.y);
    ctx.rotate((b.angle * Math.PI) / 180);
    ctx.scale(b.zoom, b.zoom);
    ctx.drawImage(b.image, -128, -128);
  }
  return c;
}
export function composite(art: Art) {
  const c = photo(art.base);
  if (art.body) context(c).drawImage(art.body, 0, 0);
  context(c).drawImage(art.ink, 0, 0);
  return c;
}
export function visible(art: Art) {
  return new Uint32Array(context(composite(art)).getImageData(0, 0, 256, 256).data.buffer).some(
    (n) => n !== 0,
  );
}
export async function importPhoto(file: File) {
  const image = await createImageBitmap(file);
  try {
    const ratio = 256 / Math.max(image.width, image.height);
    const w = image.width * ratio,
      h = image.height * ratio;
    const c = canvas();
    context(c).drawImage(image, (256 - w) / 2, (256 - h) / 2, w, h);
    return base(c);
  } finally {
    image.close();
  }
}
export function paint(
  source: Layer,
  points: number[][],
  color: string,
  size: number,
  erase: boolean,
  stylus: boolean,
  streamline = 0.48,
) {
  const c = copy(source),
    ctx = context(c);
  drawStroke(ctx, points, color, size, erase, stylus, streamline);
  return c;
}
export function drawStroke(ctx: CanvasRenderingContext2D, points: number[][], color: string,
  size: number, erase: boolean, stylus: boolean, streamline: number) {
  const outline = getStroke(points, {
    size,
    thinning: erase ? 0 : 0.52,
    smoothing: 0.72,
    streamline,
    simulatePressure: !stylus,
    last: true,
  });
  ctx.globalCompositeOperation = erase ? 'destination-out' : 'source-over';
  ctx.fillStyle = color;
  ctx.beginPath();
  for (const [x, y] of outline) ctx.lineTo(x, y);
  ctx.closePath();
  ctx.fill();
}
export function flood(source: Layer, x: number, y: number, color: string) {
  const c = copy(source),
    ctx = context(c);
  const pixels = ctx.getImageData(0, 0, 256, 256);
  const data = new Uint32Array(pixels.data.buffer);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const next = new Uint32Array(ctx.getImageData(0, 0, 1, 1).data.buffer)[0];
  const start = Math.floor(y) * 256 + Math.floor(x),
    old = data[start];
  if (old === next) return source;
  const stack = [start];
  while (stack.length) {
    const i = stack.pop()!;
    if (data[i] !== old) continue;
    data[i] = next;
    if (i % 256) stack.push(i - 1);
    if (i % 256 !== 255) stack.push(i + 1);
    if (i >= 256) stack.push(i - 256);
    if (i < 65280) stack.push(i + 256);
  }
  ctx.putImageData(pixels, 0, 0);
  return c;
}
