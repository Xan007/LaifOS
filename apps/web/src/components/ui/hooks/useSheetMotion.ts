import { useCallback, useMemo, useSyncExternalStore, type PointerEvent } from 'react';
import {
  animate,
  useDragControls,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from 'motion/react';
import { springs, timing } from '../../../lib/motion';
import { triggerHaptic } from '../../../lib/sound-haptics';

export function useSheetMotion(close: () => void, breakpoint = 640) {
  const query = useMemo(
    () => (typeof window === 'undefined' ? null : window.matchMedia(`(min-width: ${breakpoint}px)`)),
    [breakpoint],
  );
  const subscribe = useCallback(
    (update: () => void) => {
      query?.addEventListener('change', update);
      return () => query?.removeEventListener('change', update);
    },
    [query],
  );
  const desktop = useSyncExternalStore(
    subscribe,
    () => query?.matches ?? true,
    () => true,
  );
  const controls = useDragControls();
  const reduced = useReducedMotion();
  const y = useMotionValue(0);
  const backdropOpacity = useTransform(y, [0, 260], [1, 0]);
  const hidden = desktop ? { opacity: 0, scale: 0.95 } : { opacity: 0, y: 64 };
  return {
    desktop,
    y,
    backdropOpacity,
    panel: {
      style: desktop ? undefined : { y },
      initial: reduced ? (false as const) : hidden,
      animate: { pointerEvents: 'auto' as const, opacity: 1, y: 0, scale: 1 },
      exit: {
        ...(reduced ? { opacity: 0 } : { ...hidden, ...(!desktop && { y: 240 }) }),
        transition: reduced ? { duration: 0 } : timing.leave,
        pointerEvents: 'none' as const,
      },
      transition: desktop ? timing.quick : { ...springs.sheet, opacity: timing.quick },
      drag: desktop ? (false as const) : ('y' as const),
      dragControls: controls,
      dragListener: false,
      dragMomentum: false,
      dragConstraints: { top: 0, bottom: 0 },
      dragElastic: { top: 0.12, bottom: 1 },
      dragTransition: { bounceStiffness: springs.sheet.stiffness, bounceDamping: springs.sheet.damping },
      onPointerDown(event: PointerEvent<HTMLElement>) {
        const target = event.target as Element;
        if (
          !desktop &&
          event.isPrimary &&
          event.button === 0 &&
          event.currentTarget.contains(target) &&
          target.closest('[data-sheet-grip]') &&
          !target.closest('button,input,textarea,a,canvas')
        )
          controls.start(event);
      },
      onDragEnd(_: unknown, { offset, velocity }: PanInfo) {
        if (offset.y > 88 || (offset.y > 12 && velocity.y > 480)) {
          triggerHaptic('light');
          close();
        } else if (!reduced) {
          animate(y, 0, { ...springs.sheet, velocity: velocity.y });
        } else {
          y.jump(0);
        }
      },
    },
  };
}

// Measure once before FocusScope moves focus inside the panel.
export function setTriggerOrigin(panel: HTMLElement | null) {
  const trigger = document.activeElement;
  if (!panel || !trigger?.matches('button') || panel.contains(trigger)) return;
  const rect = trigger.getBoundingClientRect();
  const box = panel.getBoundingClientRect();
  const x = rect.left + rect.width / 2 - (box.left + (box.width - panel.offsetWidth) / 2);
  const y = rect.top + rect.height / 2 - (box.top + (box.height - panel.offsetHeight) / 2);
  panel.style.transformOrigin = `${x}px ${y}px`;
}
