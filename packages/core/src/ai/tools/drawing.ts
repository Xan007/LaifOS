import { z } from 'zod';

export function drawing(size: number) {
  const n = z.number().min(0).max(size);
  const color = z.string().regex(/^(#(?:[a-f\d]{3,4}|[a-f\d]{6}|[a-f\d]{8})|oklch\([\d.% /]+\))$/i);
  const points = z.array(z.array(n).length(2)).min(2).max(1024);
  const opacity = z.number().min(0).max(1);
  const style = { color, width: n.positive(), opacity, mirrorX: z.boolean() };

  return z
    .object({
      clear: z.boolean(),
      mirrorX: z.boolean(),
      background: color,
      fillColor: color,
      strokes: z.array(z.object({ ...style, points }).partial({ opacity: true, mirrorX: true })).max(128),
      shapes: z
        .array(
          z
            .object({
              kind: z.enum(['circle', 'ellipse', 'rect', 'line', 'polygon', 'path']),
              d: z.string().min(1).max(4096),
              x: n.describe('0..' + size),
              y: n.describe('0..' + size),
              radius: n.describe('circle'),
              rx: n,
              ry: n,
              width: n,
              height: n,
              x2: n,
              y2: n,
              points: points.describe('[[x,y], ...]'),
              fillColor: color,
              color,
              strokeWidth: n,
              opacity,
              mirrorX: z.boolean(),
            })
            .partial()
            .required({ kind: true }),
        )
        .max(128),
    })
    .partial();
}

export type Drawing = z.infer<ReturnType<typeof drawing>>;

function traceSmoothPath(ctx: CanvasRenderingContext2D, points: number[][]) {
  if (points.length === 0) return;
  if (points.length === 1) {
    ctx.moveTo(points[0][0], points[0][1]);
    return;
  }
  if (points.length === 2) {
    ctx.moveTo(points[0][0], points[0][1]);
    ctx.lineTo(points[1][0], points[1][1]);
    return;
  }
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length - 1; i++) {
    const mx = (points[i][0] + points[i + 1][0]) / 2;
    const my = (points[i][1] + points[i + 1][1]) / 2;
    ctx.quadraticCurveTo(points[i][0], points[i][1], mx, my);
  }
  const last = points[points.length - 1];
  ctx.lineTo(last[0], last[1]);
}

function tracePolyline(ctx: CanvasRenderingContext2D, points: number[][]) {
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
}

export function paintVectors(ctx: CanvasRenderingContext2D, a: Drawing, size: number) {
  ctx.save();
  try {
    ctx.scale(ctx.canvas.width / size, ctx.canvas.height / size);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const defaultStroke = size >= 200 ? 4 : 2;

    if (a.clear) ctx.clearRect(0, 0, size, size);
    if (a.background) {
      ctx.fillStyle = a.background;
      ctx.fillRect(0, 0, size, size);
    }

    const drawShapeOnce = (s: NonNullable<Drawing['shapes']>[number]) => {
      const { x = 0, y = 0, width = 1, height = 1, radius = 1 } = s;
      const fill = s.fillColor ?? a.fillColor;
      const hasStroke = Boolean(s.color || !fill || s.kind === 'line');

      if (s.kind === 'path') {
        if (!s.d) throw new Error('La forma path requiere el atributo SVG "d".');
        if (typeof Path2D === 'undefined') {
          throw new Error('Path2D no está disponible en este entorno.');
        }
        const p = new Path2D(s.d);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fill(p);
        }
        if (hasStroke) {
          ctx.strokeStyle = s.color ?? '#242424';
          ctx.lineWidth = s.strokeWidth ?? defaultStroke;
          ctx.stroke(p);
        }
        return;
      }

      ctx.beginPath();
      switch (s.kind) {
        case 'circle':
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          break;
        case 'ellipse':
          ctx.ellipse(x, y, s.rx ?? width / 2, s.ry ?? height / 2, 0, 0, Math.PI * 2);
          break;
        case 'rect':
          if (s.rx && typeof ctx.roundRect === 'function') {
            ctx.roundRect(x, y, width, height, s.rx);
          } else {
            ctx.rect(x, y, width, height);
          }
          break;
        case 'line':
          traceSmoothPath(
            ctx,
            s.points ?? [
              [x, y],
              [s.x2 ?? x, s.y2 ?? y],
            ],
          );
          break;
        case 'polygon':
          if (!s.points) throw new Error('La forma polygon requiere points (mínimo 2 puntos).');
          tracePolyline(ctx, s.points);
          ctx.closePath();
          break;
      }
      if (fill && s.kind !== 'line') {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (hasStroke) {
        ctx.strokeStyle = s.color ?? '#242424';
        ctx.lineWidth = s.strokeWidth ?? defaultStroke;
        ctx.stroke();
      }
    };

    for (const s of a.shapes ?? []) {
      const mirror = s.mirrorX ?? a.mirrorX ?? false;
      ctx.save();
      if (s.opacity !== undefined) ctx.globalAlpha = s.opacity;
      drawShapeOnce(s);
      if (mirror) {
        ctx.save();
        ctx.translate(size, 0);
        ctx.scale(-1, 1);
        drawShapeOnce(s);
        ctx.restore();
      }
      ctx.restore();
    }

    const drawStrokeOnce = (s: NonNullable<Drawing['strokes']>[number]) => {
      ctx.beginPath();
      traceSmoothPath(ctx, s.points);
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.stroke();
    };

    for (const s of a.strokes ?? []) {
      const mirror = s.mirrorX ?? a.mirrorX ?? false;
      ctx.save();
      if (s.opacity !== undefined) ctx.globalAlpha = s.opacity;
      drawStrokeOnce(s);
      if (mirror) {
        ctx.save();
        ctx.translate(size, 0);
        ctx.scale(-1, 1);
        drawStrokeOnce(s);
        ctx.restore();
      }
      ctx.restore();
    }
  } finally {
    ctx.restore();
  }
}
