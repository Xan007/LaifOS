import { canvas, context, copy, paint, photo, composite } from './canvas';
import type { Art, Layer, Tool } from './types';
export const guides = ['Ninguna', 'Bolita', 'Muñequito', 'Gatito', 'Fantasmita', 'Cuadrícula'];
const paths = [
  '',
  'M216 150a88 88 0 1 1-176 0a88 88 0 1 1 176 0M40 150H216M128 62V238',
  'M196 90a68 62 0 1 1-136 0a68 62 0 1 1 136 0M60 90H196M128 28V152M94 144Q60 162 58 193Q70 204 89 180L84 232Q110 248 128 222Q146 248 172 232L167 180Q186 204 198 193Q196 162 162 144',
  'M48 112L52 34L100 75Q128 68 156 75L204 34L208 112Q254 238 128 238Q2 238 48 112M48 144H208M128 75V238',
  'M48 206V116A80 80 0 0 1 208 116V206Q188 172 168 206T128 206T88 206T48 206M93 113v14M163 113v14M118 139q10 12 20 0',
  Array.from({ length: 7 }, (_, i) => 'M' + (i + 1) * 32 + ' 0v256M0 ' + (i + 1) * 32 + 'h256').join(''),
];
export function guide(ctx: CanvasRenderingContext2D, index: number, mirror: boolean) {
  ctx.save();
  ctx.strokeStyle = 'oklch(64% .13 250)';
  ctx.globalAlpha = 0.52;
  ctx.lineWidth = 1.2;
  if (index) ctx.stroke(new Path2D(paths[index] + 'M12 238H244'));
  if (mirror) {
    ctx.setLineDash([4, 4]);
    ctx.globalAlpha = 0.85;
    ctx.stroke(new Path2D('M128 0V256'));
  }
  ctx.restore();
}
export type Visibility = { base: boolean; body: boolean; ink: boolean };
export function display(a: Art, v: Visibility) {
  return composite({
    ...a,
    base: v.base ? a.base : undefined,
    body: v.body ? a.body : undefined,
    ink: v.ink ? a.ink : canvas(),
  });
}
export function transform(source: Layer, x = 0, y = 0, angle = 0, sx = 1, sy = 1) {
  const c = canvas(),
    ctx = context(c);
  ctx.translate(128 + x, 128 + y);
  ctx.rotate((angle * Math.PI) / 180);
  ctx.scale(sx, sy);
  ctx.drawImage(source, -128, -128);
  return c;
}
export function stroke(
  a: Art,
  key: 'body' | 'ink',
  tool: Tool,
  points: number[][],
  color: string,
  size: number,
  pen: boolean,
  smooth: number,
  mirror: boolean,
) {
  const source = tool === 'cut' ? photo(a.base) : (a[key] ?? canvas());
  const [x, y] = points[0],
    [u, v] = points.at(-1)!;
  if (tool === 'transform') return transform(source, u - x, v - y);
  function draw(layer: Layer, p: number[][]) {
    if (tool !== 'line' && tool !== 'oval')
      return paint(layer, p, color, size, tool === 'erase' || tool === 'cut', pen, smooth);
    const c = copy(layer),
      ctx = context(c),
      [l, t] = p[0],
      [r, b] = p.at(-1)!;
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (tool === 'line') {
      ctx.moveTo(l, t);
      ctx.lineTo(r, b);
    } else ctx.ellipse((l + r) / 2, (b + t) / 2, Math.abs(r - l) / 2, Math.abs(t - b) / 2, 0, 0, Math.PI * 2);
    ctx.stroke();
    return c;
  }
  const result = draw(source, points);
  return mirror
    ? draw(
        result,
        points.map(([px, py, z]) => [256 - px, py, z]),
      )
    : result;
}
