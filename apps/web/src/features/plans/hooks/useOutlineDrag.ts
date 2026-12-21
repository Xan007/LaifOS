import { useEffect, useRef, type PointerEvent } from 'react';
import { remove, type Placement, type Row } from '../outline';

export function useOutlineDrag(rows: Row[], onMove: (source: Row, target: Row, position: Placement) => void) {
  const root = useRef<HTMLDivElement>(null);
  const cancel = useRef<() => void>(() => {});
  const dragged = useRef(false);
  useEffect(() => () => cancel.current(), []);
  function start(e: PointerEvent<HTMLButtonElement>, source: Row) {
    if (e.button !== 0 || !e.isPrimary || !root.current) return;
    cancel.current();
    dragged.current = false;
    const grip = e.currentTarget;
    const id = e.pointerId;
    const origin = grip.parentElement!;
    const bounds = origin.getBoundingClientRect();
    const available = remove(rows, source).filter((t) => source.kind !== 'stage' || t.kind === 'stage');
    const targets = available.map((row) => ({
      row,
      el: root.current!.querySelector<HTMLElement>('[data-row="' + row.id + '"]')!,
    }));
    const sx = e.clientX,
      sy = e.clientY;
    let x = sx,
      y = sy,
      frame = 0;
    let ghost: HTMLDivElement | undefined;
    let selected: (typeof targets)[number] | undefined;
    let placement: Placement = 'after';
    grip.setPointerCapture(id);
    function locate() {
      const viewport = root.current?.getBoundingClientRect();
      const initial = origin.getBoundingClientRect();
      let best: typeof selected;
      let distance = Infinity;
      if (
        viewport &&
        (y < initial.top || y > initial.bottom) &&
        x >= viewport.left - 24 &&
        x <= viewport.right + 24 &&
        y >= viewport.top - 24 &&
        y <= viewport.bottom + 24
      ) {
        for (const target of targets) {
          const rect = target.el.getBoundingClientRect();
          const d = Math.abs(y - rect.top - rect.height / 2);
          if (d < distance) {
            distance = d;
            best = target;
          }
        }
      }
      if (best !== selected && selected) delete selected.el.dataset.drop;
      selected = best;
      if (!best) {
        if (ghost) ghost.textContent = source.label || 'Mover';
        return;
      }
      const rect = best.el.getBoundingClientRect();
      const ratio = (y - rect.top) / rect.height;
      const nest = best.row.kind === 'step' && ratio > 0.22 && ratio < 0.78 && x > rect.left + 45;
      placement =
        source.kind !== 'stage' && (best.row.kind === 'stage' || nest)
          ? 'inside'
          : ratio < 0.5
            ? 'before'
            : 'after';
      if (best.el.dataset.drop !== placement) best.el.dataset.drop = placement;
      if (ghost)
        ghost.textContent =
          placement === 'inside'
            ? (best.row.kind === 'step' ? 'Subpaso de ' : 'En etapa ') + (best.row.label || 'sin nombre')
            : source.label || 'Mover';
    }
    function scroll() {
      const edge = window.innerWidth < 768 ? 120 : 65;
      const speed =
        y < 85 ? -Math.min(14, (85 - y) / 4) : Math.min(14, Math.max(0, (y - window.innerHeight + edge) / 4));
      if (speed) {
        window.scrollBy(0, speed);
        locate();
      }
      frame = requestAnimationFrame(scroll);
    }
    function track(event: globalThis.PointerEvent) {
      if (event.pointerId !== id) return;
      x = event.clientX;
      y = event.clientY;
      if (!ghost) {
        if (Math.hypot(x - sx, y - sy) < 6) return;
        dragged.current = true;
        ghost = document.createElement('div');
        ghost.className = 'pl-drag-preview';
        ghost.style.width = bounds.width + 'px';
        ghost.style.background = getComputedStyle(origin.closest('.pl-paper')!).backgroundColor;
        ghost.style.color = getComputedStyle(origin).color;
        document.body.append(ghost);
        origin.dataset.dragging = 'true';
        frame = requestAnimationFrame(scroll);
      }
      ghost.style.transform =
        'translate3d(' +
        Math.max(8, Math.min(bounds.left + x - sx, window.innerWidth - ghost.offsetWidth - 8)) +
        'px,' +
        Math.max(0, bounds.top + y - sy - 48) +
        'px,0)';
      locate();
    }
    function cleanup() {
      cancelAnimationFrame(frame);
      ghost?.remove();
      delete origin.dataset.dragging;
      if (selected) delete selected.el.dataset.drop;
      grip.removeEventListener('pointermove', track);
      grip.removeEventListener('pointerup', finish);
      grip.removeEventListener('lostpointercapture', cleanup);
      window.removeEventListener('keydown', escape);
      window.removeEventListener('blur', cleanup);
      cancel.current = () => {};
    }
    function escape(event: KeyboardEvent) {
      if (event.key === 'Escape') cleanup();
    }
    function finish(event: globalThis.PointerEvent) {
      if (event.pointerId !== id) return;
      cleanup();
      if (selected) onMove(source, selected.row, placement);
    }
    cancel.current = cleanup;
    grip.addEventListener('pointermove', track);
    grip.addEventListener('pointerup', finish);
    grip.addEventListener('lostpointercapture', cleanup);
    window.addEventListener('keydown', escape);
    window.addEventListener('blur', cleanup);
  }
  return { root, start, dragged };
}
