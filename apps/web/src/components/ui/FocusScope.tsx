import { useState, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useIsPresent } from 'motion/react';

const selectors =
  'button:not(:disabled),a[href],input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]';
function controls(root: HTMLElement) {
  return Array.from(root.querySelectorAll<HTMLElement>(selectors)).filter(
    (el) => el.tabIndex >= 0 && el.getClientRects().length,
  );
}
export function trapTab(root: HTMLElement, e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'preventDefault'>) {
  if (e.key !== 'Tab') return;
  const items = controls(root);
  const first = items[0],
    last = items.at(-1);
  if (!root.contains(document.activeElement) || document.activeElement === (e.shiftKey ? first : last)) {
    e.preventDefault();
    (e.shiftKey ? last : first)?.focus();
  }
}
export function FocusScope({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  const [previous] = useState(() => document.activeElement);
  const present = useIsPresent();
  useLayoutEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useLayoutEffect(() => {
    if (!present) return;
    const root = ref.current!;

    const focusFirst = () => controls(root)[0]?.focus({ preventScroll: true });
    if (!root.contains(document.activeElement)) focusFirst();
    function keydown(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close.current();
        return;
      }
      trapTab(root, e);
    }
    function keepFocus(event: FocusEvent) {
      if (event.target instanceof Node && !root.contains(event.target)) focusFirst();
    }
    document.addEventListener('keydown', keydown);
    document.addEventListener('focusin', keepFocus);
    return () => {
      document.removeEventListener('keydown', keydown);
      document.removeEventListener('focusin', keepFocus);
      if (previous instanceof HTMLElement && !root.contains(previous))
        queueMicrotask(() => {
          if (root.contains(document.activeElement) || document.activeElement === document.body)
            previous.focus({ preventScroll: true });
        });
    };
  }, [present, previous]);
  return (
    <div ref={ref} className="contents">
      {children}
    </div>
  );
}
