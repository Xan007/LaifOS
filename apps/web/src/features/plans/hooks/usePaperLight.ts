import { useRef, type PointerEvent } from 'react';
import { useReducedMotion, useSpring } from 'motion/react';
import { springs } from '../../../lib/motion';

export function usePaperLight() {
  const reduced = useReducedMotion();
  const origin = useRef<{ x: number; y: number } | null>(null);
  const x = useSpring(0, springs.gentle);
  const y = useSpring(0, springs.gentle);
  const opacity = useSpring(0, springs.snappy);

  function hide() {
    origin.current = null;
    opacity.set(0);
  }

  function follow(event: PointerEvent<HTMLElement>) {
    if (reduced || event.pointerType !== 'mouse' || event.buttons) return;
    // Measure once on entry. Page coordinates stay relative to the paper while scrolling.
    if (!origin.current) {
      const bounds = event.currentTarget.getBoundingClientRect();
      origin.current = { x: bounds.left + window.scrollX, y: bounds.top + window.scrollY };
      x.jump(event.pageX - origin.current.x);
      y.jump(event.pageY - origin.current.y);
      opacity.set(1);
    } else {
      x.set(event.pageX - origin.current.x);
      y.set(event.pageY - origin.current.y);
    }
  }

  return {
    light: { x, y, opacity },
    events: { onPointerMove: follow, onPointerLeave: hide, onPointerCancel: hide, onPointerDown: hide },
  };
}
