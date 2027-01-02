import { useLayoutEffect, useRef, useState, useTransition, type PointerEvent } from 'react';
import { animate, useMotionValue, useReducedMotion, useTransform } from 'motion/react';
import { springs } from '../../../lib/motion';
import { triggerHaptic } from '../../../lib/sound-haptics';
import type { DockId, ViewId } from '../navigation';

type Gesture = {
  id: number;
  x: number;
  y: number;
  left: number;
  width: number;
  dragging: boolean;
};

export function useDock(view: ViewId | 'training' | 'shopping', navigate: (next: DockId) => void,
  sections: readonly { id: DockId }[]) {
  const clamp = (n: number) => Math.max(0, Math.min(sections.length - 1, n));
  const active = sections.findIndex((item) => item.id === view);
  const [pending, start] = useTransition();
  const [choice, setChoice] = useState(active);
  const [preview, setPreview] = useState<number | null>(null);
  const selected = preview ?? (pending ? choice : active);
  const trackRef = useRef<HTMLDivElement>(null);
  const gesture = useRef<Gesture | null>(null);
  const consumed = useRef(false);
  const reduced = useReducedMotion();
  const position = useMotionValue(Math.max(0, active));
  const x = useTransform(position, (value) => `${value * 100}%`);

  useLayoutEffect(() => {
    if (gesture.current?.dragging || selected < 0) return;
    if (reduced) return position.jump(selected);
    const animation = animate(position, selected, springs.dock);
    return () => animation.stop();
  }, [selected, preview, position, reduced]);

  const pendingFrame = useRef(0);
  useLayoutEffect(() => () => cancelAnimationFrame(pendingFrame.current), [view]);

  function choose(index: number) {
    cancelAnimationFrame(pendingFrame.current);
    if (index !== active) triggerHaptic('selection');
    setChoice(index);
    if (view === 'today' && sections[index].id === 'journal') {
      // Leave a paint for the lightweight dock and header before mounting the history.
      setPreview(index);
      pendingFrame.current = requestAnimationFrame(() => {
        pendingFrame.current = requestAnimationFrame(() => {
          setPreview(null);
          start(() => navigate(sections[index].id));
        });
      });
    } else start(() => navigate(sections[index].id));
  }

  function begin(event: PointerEvent<HTMLButtonElement>, index: number) {
    if (!event.isPrimary || event.button !== 0) return;
    // The pressed button itself can still be scaling from a previous tap.
    if (!trackRef.current) return;
    const { left, width } = trackRef.current.getBoundingClientRect();
    cancelAnimationFrame(pendingFrame.current);
    event.currentTarget.setPointerCapture(event.pointerId);
    consumed.current = false;
    gesture.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left,
      width: width / sections.length,
      dragging: false,
    };
    setPreview(index);
  }

  function cancel(event: PointerEvent<HTMLElement>) {
    if (gesture.current?.id !== event.pointerId) return;
    gesture.current = null;
    consumed.current = true;
    setPreview(null);
  }

  function track(event: PointerEvent<HTMLElement>) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    const dx = Math.abs(event.clientX - g.x);
    const dy = Math.abs(event.clientY - g.y);
    if (dy > 54 || (!g.dragging && dy > 10 && dy > dx)) return cancel(event);
    if (!g.dragging && dx < 7) return;
    g.dragging = true;
    const at = clamp((event.clientX - g.left) / g.width - 0.5);
    const nearest = Math.round(at);
    // No easing while the finger controls the indicator.
    position.jump(reduced ? nearest : at);
    setPreview((prev) => {
      if (prev !== null && prev !== nearest) triggerHaptic('selection');
      return nearest;
    });
  }

  function release(event: PointerEvent<HTMLElement>) {
    const g = gesture.current;
    if (!g || g.id !== event.pointerId) return;
    track(event);
    if (!gesture.current) return;
    const index = clamp(Math.floor((event.clientX - g.left) / g.width));
    gesture.current = null;
    consumed.current = true;
    setPreview(null);
    if (!g.dragging || index !== active) choose(index);
  }

  return {
    trackRef,
    selected,
    pressed: preview !== null,
    x,
    begin,
    click(index: number, detail: number) {
      if (!consumed.current || detail === 0) choose(index);
      consumed.current = false;
    },
    events: {
      onPointerMove: track,
      onPointerUp: release,
      onPointerCancel: cancel,
      onLostPointerCapture: cancel,
    },
  };
}
