import { useFrameBatch } from '../../../components/ui/hooks/useFrameBatch';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { Art, PaintTarget, Plan } from '../model';

function invert(source: HTMLCanvasElement) {
  const result = document.createElement('canvas');
  result.width = result.height = source.width;
  const ctx = result.getContext('2d')!;
  ctx.fillRect(0, 0, result.width, result.height);
  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(source, 0, 0);
  return result;
}

export function usePainter(plan: Plan, step: PaintTarget, save: (art?: Art) => void) {
  const [gif, setGif] = useState(step.art?.gif ?? plan.favorite);
  const [reveal, mode] = useState(!!step.art?.gif || (!step.art && !!plan.favorite));
  const [search, open] = useState(false);
  const [tone, setTone] = useState<number>();
  const [color, setColor] = useState(plan.ink);
  const [width, setWidth] = useState(22);
  const [erase, setErase] = useState(false);
  const [ready, setReady] = useState(false);
  const [marked, mark] = useState(!!step.art?.drawing || !!step.art?.gif);
  const [saved, savedStamp] = useState(false);
  const [undo, setUndo] = useState<ImageData[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null);
  const batch = useFrameBatch();
  const pointer = useRef<{ samples: { x: number; y: number }[]; id: number; x: number; y: number } | null>(null);
  const size = useRef(Math.round(300 * Math.max(2, window.devicePixelRatio))).current;
  const drafts = useRef<{ paint?: ImageData; gif?: ImageData }>({});
  function switchMode(next: boolean) {
    if (next === reveal) return;
    drafts.current[reveal ? 'gif' : 'paint'] = context().getImageData(0, 0, size, size);
    mode(next);
  }
  function cover() {
    const ctx = context();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = getComputedStyle(canvas.current!.parentElement!).backgroundColor;
    ctx.fillRect(0, 0, size, size);
  }
  function check() {
    const pixels = context().getImageData(0, 0, size, size).data;
    for (let i = 3; i < pixels.length; i += 4) {
      if (reveal ? pixels[i] < 255 : pixels[i] > 0) {
        mark(true);
        return;
      }
    }
    mark(false);
  }
  useEffect(() => {
    setReady(false);
    setUndo([]);
    const ctx = context();
    ctx.clearRect(0, 0, size, size);
    const draft = drafts.current[reveal ? 'gif' : 'paint'];
    if (draft) {
      ctx.putImageData(draft, 0, 0);
      check();
      setReady(true);
      return;
    }
    if (reveal && (!step.art?.gif || step.art.mask)) cover();
    const src = reveal ? step.art?.mask : step.art?.drawing;
    if (!src) {
      check();
      setReady(true);
      return;
    }
    const img = new Image();
    img.onload = () => {
      ctx.globalCompositeOperation = reveal ? 'destination-out' : 'source-over';
      ctx.drawImage(img, 0, 0, size, size);
      check();
      setReady(true);
    };
    img.src = src;
    return () => {
      img.onload = null;
    };
  }, [step.id, reveal, size]);
  function context() {
    return canvas.current!.getContext('2d', { willReadFrequently: true })!;
  }
  function snapshot() {
    const frame = context().getImageData(0, 0, size, size);
    setUndo((prev) => [...prev.slice(-11), frame]);
  }
  function paint(e: PointerEvent<HTMLCanvasElement>) {
    if (!ready || !e.isPrimary || e.button > 0) return;
    if (e.type !== 'pointerdown' && pointer.current?.id !== e.pointerId) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) * size) / rect.width,
      y = ((e.clientY - rect.top) * size) / rect.height;
    const ctx = context();
    if (e.type === 'pointerdown') {
      e.currentTarget.setPointerCapture(e.pointerId);
      snapshot();
      savedStamp(false);
      pointer.current = { id: e.pointerId, x, y, samples: [] };
      ctx.globalCompositeOperation = reveal || erase ? 'destination-out' : 'source-over';
      ctx.strokeStyle = getComputedStyle(e.currentTarget).color;
      ctx.lineWidth = (width * size) / 280;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 0.01, y);
      ctx.stroke();
      return;
    }
    const p = pointer.current;
    if (!p || p.id !== e.pointerId) return;
    const samples = e.nativeEvent.getCoalescedEvents?.();
    for (const point of samples?.length ? samples : [e.nativeEvent]) {
      p.samples.push({
        x: ((point.clientX - rect.left) * size) / rect.width,
        y: ((point.clientY - rect.top) * size) / rect.height,
      });
    }
    batch.schedule(() => {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      for (const point of p.samples) {
        ctx.quadraticCurveTo(p.x, p.y, (p.x + point.x) / 2, (p.y + point.y) / 2);
        p.x = point.x;
        p.y = point.y;
      }
      p.samples.length = 0;
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    });
  }

  function endStroke() {
    batch.flush();
    pointer.current = null;
    check();
  }

  function finish() {
    if (!marked) return save(undefined);
    save(
      reveal ? { gif, mask: invert(canvas.current!).toDataURL() } : { drawing: canvas.current!.toDataURL() },
    );
  }
  return {
    gif,
    setGif,
    reveal,
    search,
    open,
    tone,
    setTone,
    color,
    setColor,
    width,
    setWidth,
    erase,
    setErase,
    ready,
    marked,
    mark,
    saved,
    savedStamp,
    undo,
    setUndo,
    canvas,
    endStroke,
    size,
    switchMode,
    cover,
    check,
    context,
    snapshot,
    paint,
    finish,
  };
}
