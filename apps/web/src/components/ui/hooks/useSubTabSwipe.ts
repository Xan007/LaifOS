import { useCallback, useRef, type PointerEvent } from 'react';
import { animate, useMotionValue, useReducedMotion, type MotionValue } from 'motion/react';
import { SPRING_TACTILE } from '../../../lib/motion';
import { triggerHaptic } from '../../../lib/sound-haptics';

export interface SubTabSwipeOptions<T extends string> {
  tabs: readonly T[];
  active: T;
  onChange: (next: T, direction: 1 | -1) => void;
  disabled?: boolean;
  edgeGuardPx?: number;
  axisLockPx?: number;
  axisRatio?: number;
  commitDistancePx?: number;
  commitVelocityPxMs?: number;
}

const BLOCKED_SELECTOR = [
  '[data-no-swipe="true"]',
  'input',
  'textarea',
  'select',
  'canvas',
  '[role="slider"]',
  '[role="application"]',
].join(',');

export function isBlockedSwipeTarget(target: EventTarget | null, boundary: Element | null): boolean {
  if (!(target instanceof Element)) return false;
  if (target.closest(BLOCKED_SELECTOR)) return true;
  const editable = target.closest('[contenteditable="true"]');
  if (
    editable &&
    typeof document !== 'undefined' &&
    document.activeElement instanceof Node &&
    editable.contains(document.activeElement)
  ) {
    return true;
  }
  let node: Element | null = target;
  while (node && node !== boundary) {
    if (typeof window !== 'undefined') {
      const style = window.getComputedStyle(node);
      const overflowX = style.overflowX;
      if (
        (overflowX === 'auto' || overflowX === 'scroll') &&
        node.scrollWidth > node.clientWidth + 2
      ) {
        return true;
      }
    }
    node = node.parentElement;
  }
  return false;
}

export function computeRubberOffset(dx: number, atEdge: boolean): number {
  if (!atEdge) return Math.max(-72, Math.min(72, dx * 0.32));
  const sign = Math.sign(dx);
  return sign * Math.min(28, Math.pow(Math.abs(dx), 0.72) * 1.1);
}

export function shouldCommitSwipe(
  dx: number,
  velocityPxMs: number,
  commitDistancePx: number,
  commitVelocityPxMs: number,
): boolean {
  const absDx = Math.abs(dx);
  if (absDx >= commitDistancePx) return true;
  return absDx >= 22 && dx * velocityPxMs > 0 && Math.abs(velocityPxMs) >= commitVelocityPxMs;
}

interface GestureState {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastTime: number;
  vx: number;
  locked: 'none' | 'horizontal' | 'vertical';
}

export interface SubTabSwipeResult {
  dragX: MotionValue<number>;
  handlers: {
    onPointerDown: (event: PointerEvent<HTMLElement>) => void;
    onPointerMove: (event: PointerEvent<HTMLElement>) => void;
    onPointerUp: (event: PointerEvent<HTMLElement>) => void;
    onPointerCancel: (event: PointerEvent<HTMLElement>) => void;
  };
}

export function useSubTabSwipe<T extends string>({
  tabs,
  active,
  onChange,
  disabled = false,
  edgeGuardPx = 24,
  axisLockPx = 14,
  axisRatio = 1.6,
  commitDistancePx = 52,
  commitVelocityPxMs = 0.35,
}: SubTabSwipeOptions<T>): SubTabSwipeResult {
  const reduced = Boolean(useReducedMotion());
  const dragX = useMotionValue(0);
  const gestureRef = useRef<GestureState | null>(null);
  const activeIndex = tabs.indexOf(active);

  const resetPosition = useCallback(() => {
    if (reduced) {
      dragX.jump(0);
      return;
    }
    animate(dragX, 0, SPRING_TACTILE);
  }, [dragX, reduced]);

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      if (disabled || tabs.length < 2 || activeIndex < 0) return;
      if (!event.isPrimary || event.pointerType !== 'touch') return;
      if (typeof window === 'undefined' || typeof document === 'undefined') return;
      if (document.querySelector('[role="dialog"], dialog[open]')) return;
      if (window.getSelection()?.toString().trim()) return;
      if (event.clientX <= edgeGuardPx || event.clientX >= window.innerWidth - edgeGuardPx) return;
      if (isBlockedSwipeTarget(event.target, event.currentTarget)) return;

      gestureRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastTime: event.timeStamp || performance.now(),
        vx: 0,
        locked: 'none',
      };
    },
    [activeIndex, disabled, edgeGuardPx, tabs.length],
  );

  const onPointerMove = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const g = gestureRef.current;
      if (!g || g.pointerId !== event.pointerId) return;
      const dx = event.clientX - g.startX;
      const dy = event.clientY - g.startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);

      if (g.locked === 'vertical') return;
      if (g.locked === 'none') {
        if (absDy > 10 && absDy * axisRatio >= absDx) {
          g.locked = 'vertical';
          return;
        }
        if (absDx > axisLockPx && absDx > absDy * axisRatio) {
          g.locked = 'horizontal';
        } else {
          return;
        }
      }

      const now = event.timeStamp || performance.now();
      const dt = Math.max(1, now - g.lastTime);
      g.vx = (event.clientX - g.lastX) / dt;
      g.lastX = event.clientX;
      g.lastTime = now;

      if (!reduced) {
        const atEdge = (activeIndex === 0 && dx > 0) || (activeIndex === tabs.length - 1 && dx < 0);
        dragX.jump(computeRubberOffset(dx, atEdge));
      }
    },
    [activeIndex, axisLockPx, axisRatio, dragX, reduced, tabs.length],
  );

  const finishGesture = useCallback(
    (event: PointerEvent<HTMLElement>, cancelled: boolean) => {
      const g = gestureRef.current;
      if (!g || g.pointerId !== event.pointerId) return;
      gestureRef.current = null;
      if (g.locked !== 'horizontal') return;

      const dx = event.clientX - g.startX;
      const direction: 1 | -1 = dx < 0 ? 1 : -1;
      const nextIndex = activeIndex + direction;
      const validTarget = nextIndex >= 0 && nextIndex < tabs.length;

      if (
        !cancelled && !disabled &&
        validTarget &&
        shouldCommitSwipe(dx, event.timeStamp - g.lastTime > 100 ? 0 : g.vx, commitDistancePx, commitVelocityPxMs)
      ) {
        dragX.jump(0);
        triggerHaptic('light');
        onChange(tabs[nextIndex]!, direction);
      } else {
        resetPosition();
      }
    },
    [activeIndex, disabled, commitDistancePx, commitVelocityPxMs, dragX, onChange, resetPosition, tabs],
  );

  const onPointerUp = useCallback(
    (event: PointerEvent<HTMLElement>) => finishGesture(event, false),
    [finishGesture],
  );
  const onPointerCancel = useCallback(
    (event: PointerEvent<HTMLElement>) => finishGesture(event, true),
    [finishGesture],
  );

  return {
    dragX,
    handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel },
  };
}
