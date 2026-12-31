import { useRef, type PointerEvent } from 'react';
import { Bloom } from '../../components/ui/Completion';
import { triggerHaptic } from '../../lib/sound-haptics';
import type { usePlans } from './hooks/usePlans';
import { quick, type PaintTarget } from './model';
import { Mark } from './Tools';

const size = 160;
type Point = { x: number; y: number };

export function StepSquare({ state, step }: { state: ReturnType<typeof usePlans>; step: PaintTarget }) {
  const { plan, paint, fill, large } = state;
  const pen = useRef<{ id: number; start: Point; drawing: boolean } | undefined>(undefined);
  const skipClick = useRef(false);
  const canvas = useRef<HTMLCanvasElement>(null);

  function point(event: PointerEvent<HTMLButtonElement>) {
    const box = canvas.current!.getBoundingClientRect();
    return {
      x: (event.clientX - box.left) * size / box.width,
      y: (event.clientY - box.top) * size / box.height,
    };
  }

  function start(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    skipClick.current = false;
    if (!canvas.current) return;
    // Preserve full-resolution artwork from the painter. Only continue inline strokes here.
    if (step.art?.drawing) {
      const original = event.currentTarget.querySelector('img');
      if (!original?.complete || original.naturalWidth !== size) return;
    }
    event.currentTarget.setPointerCapture(event.pointerId);
    pen.current = { id: event.pointerId, start: point(event), drawing: false };
  }

  function draw(event: PointerEvent<HTMLButtonElement>) {
    const stroke = pen.current;
    if (!stroke || stroke.id !== event.pointerId || !canvas.current) return;
    const { x, y } = point(event);
    const ctx = canvas.current.getContext('2d');
    if (!ctx) return;
    if (!stroke.drawing) {
      if (Math.hypot(x - stroke.start.x, y - stroke.start.y) < size / 9) return;
      const original = event.currentTarget.querySelector('img');
      if (step.art?.drawing && original) ctx.drawImage(original, 0, 0);
      stroke.drawing = true;
      ctx.strokeStyle = getComputedStyle(canvas.current).color;
      ctx.lineWidth = size * .17;
      ctx.lineJoin = ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(stroke.start.x, stroke.start.y);
    }
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  function end(event: PointerEvent<HTMLButtonElement>) {
    if (pen.current?.id !== event.pointerId) return;
    const drawing = pen.current.drawing;
    pen.current = undefined;
    if (!drawing || !canvas.current) return;
    skipClick.current = true;
    if (event.type === 'pointerup') {
      fill(step, { drawing: canvas.current.toDataURL() });
      triggerHaptic('light');
    }
    canvas.current.getContext('2d')?.clearRect(0, 0, size, size);
  }

  return (
    <button type="button" data-no-swipe="true" className="pl-target relative"
      aria-pressed={!!step.art} aria-label={step.label}
      title={step.art ? 'Ver o quitar relleno' : 'Toca o raya el cuadrito'}
      onPointerDown={start} onPointerMove={draw} onPointerUp={end}
      onPointerCancel={end} onLostPointerCapture={end}
      onClick={event => {
        if (skipClick.current && event.detail) return;
        if (plan.paintFirst || step.art?.drawing || step.art?.gif) return paint(step);
        fill(step, step.art ? undefined : quick(plan));
        triggerHaptic('light');
      }}>
      {state.finishedStep === step.id && <Bloom key={state.completion} finish color={plan.ink} />}
      <Mark stepId={step.id} art={step.art} large={large}
        previewInk={plan.paintFirst || plan.stamp || plan.favorite ? undefined : plan.ink}>
        {(!step.art || step.art.drawing) && <canvas ref={canvas} width={size} height={size} aria-hidden style={{ color: plan.ink }} />}
      </Mark>
    </button>
  );
}
