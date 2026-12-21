import { useFrameBatch } from '../../components/ui/hooks/useFrameBatch';
import { Choice } from '../../components/ui/Choice';
import { CopyDrawing } from './CopyDrawing';
import { Materials, colors } from './Materials';
import { Layers } from './Layers';
import { Toggle } from './Toggle';
import { display, stroke, guide, guides } from './drawingTools';
import { useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import { Button } from '../../components/ui/Controls';
import { base, canvas, context, flood } from './canvas';
import type { Timeline } from './hooks/useTimeline';
import type { Art, Tool } from './types';
import { BrushBar } from './BrushBar';

export function Drawing({ t, animate }: { t: Timeline; animate: boolean }) {
  const [more, expand] = useState(false);
  const { current, art, change, index, frames } = t;
  const [tool, pick] = useState<Tool>('brush'),
    [size, width] = useState(8),
    [color, tint] = useState(
      () => getComputedStyle(document.documentElement).getPropertyValue('--ink').trim() || colors[0],
    );
  const [onion, skin] = useState(false),
    [next, show] = useState(false);
  const [key, choose] = useState<'ink' | 'body'>('ink'),
    [shown, set] = useState({ base: true, body: true, ink: true }),
    [mirror, reflect] = useState(false),
    [zoom, scale] = useState(1),
    [smooth, adjust] = useState(0.48),
    [pattern, template] = useState(1),
    [enabled, enable] = useState(false);
  const [pan, move] = useState(false);
  const batch = useFrameBatch();
  const surface = useRef<HTMLCanvasElement>(null);
  const gesture = useRef<{
    pointer: number;
    points: number[][];
    draft: Art;
  } | null>(null);
  const isBase = tool === 'move' || tool === 'cut';
  const active = isBase ? 'base' : key;

  function draw(value: Art) {
    const el = surface.current;
    if (!el || el.width < 1 || el.height < 1) return;
    const ctx = context(el);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, el.width, el.height);

    ctx.save();
    ctx.scale(el.width / 256, el.height / 256);
    guide(ctx, enabled ? pattern : 0, false);
    if (animate && onion) {
      for (const f of [frames[index - 1], next ? frames[index + 1] : undefined]) {
        if (!f) continue;
        const layer = display(f.art, shown),
          ghost = context(layer);
        ghost.globalCompositeOperation = 'source-atop';
        ghost.fillStyle = f === frames[index - 1] ? 'oklch(65% .19 28)' : 'oklch(65% .18 250)';
        ghost.fillRect(0, 0, 256, 256);
        ctx.globalAlpha = 0.26;
        ctx.drawImage(layer, 0, 0, 256, 256);
        ctx.globalAlpha = 1;
      }
    }
    ctx.drawImage(display(value, shown), 0, 0, 256, 256);
    guide(ctx, 0, mirror);
    ctx.restore();
  }

  useLayoutEffect(() => {
    gesture.current = null;
    const el = surface.current!;
    const resize = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w < 1 || h < 1) return;
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const nextW = Math.round(w * dpr);
      const nextH = Math.round(h * dpr);
      if (el.width !== nextW || el.height !== nextH) {
        el.width = nextW;
        el.height = nextH;
      }
      draw(art);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(el);
    return () => { observer.disconnect(); batch.cancel(); };
  }, [current, index, animate, onion, next, frames, shown, mirror, zoom, enabled, pattern]);

  function canvasCoords(e: PointerEvent<HTMLCanvasElement>) {
    const el = e.currentTarget;
    if (e.target === el && el.clientWidth > 0 && el.clientHeight > 0) {
      const x = Math.max(0, Math.min(255.99, (e.nativeEvent.offsetX * 256) / el.clientWidth));
      const y = Math.max(0, Math.min(255.99, (e.nativeEvent.offsetY * 256) / el.clientHeight));
      return { x, y };
    }
    const rect = el.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) return null;
    return {
      x: Math.max(0, Math.min(255.99, ((e.clientX - rect.left) * 256) / rect.width)),
      y: Math.max(0, Math.min(255.99, ((e.clientY - rect.top) * 256) / rect.height)),
    };
  }

  function commitGesture() {
    const g = gesture.current;
    if (!g) return;
    batch.flush();
    gesture.current = null;
    if (g.points.length > 0) change(g.draft);
  }

  function pointer(e: PointerEvent<HTMLCanvasElement>) {
    if (zoom > 1 && pan) {
      const el = e.currentTarget;
      if (e.type === 'pointerdown') el.setPointerCapture(e.pointerId);
      if (e.type === 'pointermove' && el.hasPointerCapture(e.pointerId))
        el.parentElement?.scrollBy(-e.movementX, -e.movementY);
      return;
    }
    const coords = canvasCoords(e);
    if (!coords) return;
    const { x, y } = coords;
    const el = e.currentTarget;

    if (e.type === 'pointerdown') {
      if (gesture.current || e.button !== 0) return;
      if (!shown[active] && tool !== 'sample') return;
      if (isBase && !art.base) return;
      if (tool === 'sample') {
        const [r, g, b, a] = context(display(art, shown)).getImageData(x, y, 1, 1).data;
        if (a) {
          tint('rgb(' + [r, g, b].join(' ') + ')');
          pick('brush');
        }
        return;
      }
      if (tool === 'bucket') {
        const filled = flood(art[key] ?? canvas(), x, y, color);
        change({ [key]: mirror ? flood(filled, 255 - Math.floor(x), y, color) : filled });
        return;
      }
      el.setPointerCapture(e.pointerId);
      gesture.current = { pointer: e.pointerId, points: [], draft: art };
    }

    const g = gesture.current;
    if (!g || g.pointer !== e.pointerId) return;
    if (e.type === 'pointermove' && !(e.buttons & 1)) {
      commitGesture();
      return;
    }
    g.points.push([x, y, e.pressure || 0.5]);
    const pen = e.pointerType === 'pen';
    batch.schedule(() => {
      if (tool === 'move' && art.base) {
        g.draft = {
          ...art,
          base: {
            ...art.base,
            x: art.base.x + x - g.points[0][0],
            y: art.base.y + y - g.points[0][1],
          },
        };
      } else {
        const layer = stroke(art, key, tool, g.points, color, size, pen, smooth, mirror);
        g.draft = isBase ? { ...art, base: base(layer) } : { ...art, [key]: layer };
      }
      draw(g.draft);
    });
    if (e.type === 'pointerup') {
      commitGesture();
    }
  }

  return (
    <div>
      {animate && (
        <CopyDrawing
          key={t.state + '-' + t.index}
          t={t}
          applied={() => {
            set({ base: true, body: true, ink: true });
            pick('brush');
            choose('ink');
            move(false);
            scale(1);
          }}
        />
      )}
      <BrushBar
        t={t}
        tool={tool}
        more={more}
        pick={(id) => {
          pick(id);
          move(false);
          set({ ...shown, [id === 'move' || id === 'cut' ? 'base' : key]: true });
        }}
        toggle={() => {
          if (more) {
            pick('brush');
            choose('ink');
            scale(1);
            move(false);
            enable(false);
            reflect(false);
            skin(false);
            set({ base: true, ink: true, body: true });
          }
          expand(!more);
        }}
      />
      {more && (
        <Layers
          t={t}
          tool={tool}
          active={active}
          shown={shown}
          set={set}
          select={(k) => {
            set({ ...shown, [k]: true });
            if (k === 'base') pick('move');
            else {
              choose(k);
              if (isBase) pick('brush');
            }
          }}
        />
      )}
      <div className="es-viewport">
        <canvas
          style={{ width: zoom * 100 + '%', height: zoom * 100 + '%' }}
          ref={surface}
          aria-label="Lienzo de dibujo"
          className="es-draw"
          onPointerDown={pointer}
          onPointerMove={pointer}
          onPointerUp={pointer}
          onLostPointerCapture={commitGesture}
          onPointerCancel={() => {
            batch.cancel();
            gesture.current = null;
            draw(art);
          }}
        />
      </div>
      {more && (
        <>
          <div className="es-line">
            <Toggle
              active={enabled}
              set={(v) => {
                enable(v);
                if (!pattern) template(1);
              }}
            >
              Plantilla guía
            </Toggle>
            <Choice label="Plantilla guía" value={enabled ? pattern : 0}
              items={guides.map((label, value) => ({ label, value }))}
              change={value => { template(value); enable(!!value); }} />
            {zoom > 1 && (
              <Button aria-pressed={pan} onClick={() => move(!pan)}>
                Desplazar lienzo
              </Button>
            )}
            {[1, 1.5, 2].map((n) => (
              <Button
                key={n}
                aria-pressed={zoom === n}
                onClick={() => {
                  scale(n);
                  move(false);
                }}
              >
                {n}×
              </Button>
            ))}
          </div>
          <div className="es-line">
            <Toggle active={mirror} set={reflect}>
              Espejo
            </Toggle>
            <label>
              Estabilizador
              <Choice label="Estabilizador" value={smooth} change={adjust}
                items={[0.12, 0.48, 0.87].map((value, i) => ({ value, label: ['Bajo', 'Medio', 'Alto'][i] }))} />
            </label>
          </div>
        </>
      )}
      <Materials
        more={more}
        animate={animate}
        t={t}
        {...{ tool, pick, color, tint, size, width, layer: key, onion, skin, next, show }}
      />
    </div>
  );
}
