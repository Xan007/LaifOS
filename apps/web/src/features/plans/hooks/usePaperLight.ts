import { useEffect, useRef, type PointerEvent } from 'react';
import { useReducedMotion, useSpring } from 'motion/react';
import { springs } from '../../../lib/motion';

export function usePaperLight(enableTilt = false) {
  const reduced = useReducedMotion();
  const origin = useRef<{ x: number; y: number; w: number; h: number } | null>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<number>(0);
  const x = useSpring(0, springs.gentle);
  const y = useSpring(0, springs.gentle);
  const opacity = useSpring(0, springs.snappy);

  useEffect(() => () => {
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
  }, []);

  function applyVars(nx: number, ny: number, active: boolean) {
    const el = surfaceRef.current;
    if (!el) return;
    const px = Math.max(0, Math.min(100, nx * 100));
    const py = Math.max(0, Math.min(100, ny * 100));
    el.style.setProperty('--px', `${px.toFixed(1)}%`);
    el.style.setProperty('--py', `${py.toFixed(1)}%`);
    el.style.setProperty('--bg-x', `${(20 + nx * 60).toFixed(1)}%`);
    el.style.setProperty('--bg-y', `${(20 + ny * 60).toFixed(1)}%`);
    el.style.setProperty('--foil-o', active ? '1' : '0');
    if (enableTilt && !reduced) {
      const tiltY = active ? (nx - 0.5) * 6.5 : 0;
      const tiltX = active ? (0.5 - ny) * 5.2 : 0;
      el.style.setProperty('--tilt-x', `${tiltX.toFixed(2)}deg`);
      el.style.setProperty('--tilt-y', `${tiltY.toFixed(2)}deg`);
      el.dataset.tilting = active ? 'true' : 'false';
    } else {
      el.style.setProperty('--tilt-x', '0deg');
      el.style.setProperty('--tilt-y', '0deg');
      el.dataset.tilting = 'false';
    }
  }

  function hide() {
    origin.current = null;
    opacity.set(0);
    if (frameRef.current) cancelAnimationFrame(frameRef.current);
    applyVars(0.5, 0.4, false);
  }

  function follow(event: PointerEvent<HTMLElement>) {
    if (reduced || event.pointerType !== 'mouse' || event.buttons) return;
    // Measure once on entry. Page coordinates stay relative to the paper while scrolling.
    if (!origin.current) {
      const bounds = event.currentTarget.getBoundingClientRect();
      origin.current = {
        x: bounds.left + window.scrollX,
        y: bounds.top + window.scrollY,
        w: Math.max(1, bounds.width),
        h: Math.max(1, bounds.height),
      };
      const lx = event.pageX - origin.current.x;
      const ly = event.pageY - origin.current.y;
      x.jump(lx);
      y.jump(ly);
      opacity.set(1);
      applyVars(lx / origin.current.w, ly / origin.current.h, true);
    } else {
      const lx = event.pageX - origin.current.x;
      const ly = event.pageY - origin.current.y;
      const nx = lx / origin.current.w;
      const ny = ly / origin.current.h;
      x.set(lx);
      y.set(ly);
      if (frameRef.current) cancelAnimationFrame(frameRef.current);
      frameRef.current = requestAnimationFrame(() => applyVars(nx, ny, true));
    }
  }

  return {
    surfaceRef,
    light: { x, y, opacity },
    events: { onPointerMove: follow, onPointerLeave: hide, onPointerCancel: hide, onPointerDown: hide },
  };
}
