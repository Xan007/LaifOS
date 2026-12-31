import { useEffect, useRef, type PointerEvent } from 'react';
import { useReducedMotion } from 'motion/react';

// Measure the stationary slot once. Only the active surface and its two
// decorative layers receive writes, never the rest of the card tree.
export function useCardTilt() {
  const reduced = useReducedMotion();
  const frame = useRef(0);
  const bounds = useRef<DOMRect | null>(null);
  const point = useRef({ x: 0, y: 0 });
  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  function reset(event: PointerEvent<HTMLDivElement>) {
    if (!bounds.current) return;
    bounds.current = null;
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    const surface = event.currentTarget.firstElementChild as HTMLElement;
    surface.removeAttribute('data-tilting');
    surface.style.removeProperty('transform');
    surface.querySelector<HTMLElement>('.pl-foil-layer')?.removeAttribute('style');
  }

  function follow(event: PointerEvent<HTMLDivElement>) {
    if (reduced || event.pointerType !== 'mouse' || event.buttons) return;
    const slot = event.currentTarget;
    if (!bounds.current) {
      const rect = slot.getBoundingClientRect();
      bounds.current = new DOMRect(rect.x + window.scrollX, rect.y + window.scrollY, rect.width, rect.height);
    }
    point.current.x = event.pageX;
    point.current.y = event.pageY;
    if (frame.current) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const box = bounds.current;
      if (!box || !box.width || !box.height) return;
      const x = Math.min(1, Math.max(0, (point.current.x - box.x) / box.width));
      const y = Math.min(1, Math.max(0, (point.current.y - box.y) / box.height));
      const surface = slot.firstElementChild as HTMLElement;
      surface.dataset.tilting = 'true';
      surface.style.transform = 'perspective(950px) rotateX(' + (0.5 - y) * 6 + 'deg) rotateY(' + (x - 0.5) * 8 + 'deg) translateZ(6px)';
      const foil = surface.querySelector<HTMLElement>('.pl-foil-layer');
      if (!foil) return;
      foil.style.setProperty('--px', x * 100 + '%');
      foil.style.setProperty('--py', y * 100 + '%');
      foil.style.setProperty('--bg-x', 20 + x * 60 + '%');
      foil.style.setProperty('--bg-y', 20 + y * 60 + '%');
    });
  }

  return { onPointerMove: follow, onPointerLeave: reset, onPointerCancel: reset, onPointerDown: reset };
}
