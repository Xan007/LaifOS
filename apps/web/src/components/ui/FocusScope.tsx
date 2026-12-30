import { useState, useLayoutEffect, useRef, type ReactNode } from 'react';
import { useIsPresent } from 'motion/react';

// Portals are siblings in the DOM. Only the newest live scope owns focus.
const scopes: HTMLElement[] = [];

function focusFirst(root: HTMLElement) {
  controls(root)[0]?.focus({ preventScroll: true });
}

const selectors =
  'button:not(:disabled),a[href],summary,input:not(:disabled),textarea:not(:disabled),select:not(:disabled),[tabindex="0"]';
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
  const [previous] = useState(() => (typeof document !== 'undefined' ? document.activeElement : null));
  const present = useIsPresent();
  useLayoutEffect(() => {
    close.current = onClose;
  }, [onClose]);
  useLayoutEffect(() => {
    if (!present) return;
    const root = ref.current!;

    scopes.push(root);
    const active = () => scopes.at(-1) === root;
    if (!root.contains(document.activeElement)) focusFirst(root);
    function keydown(e: KeyboardEvent) {
      if (!active() || e.defaultPrevented || e.isComposing) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        close.current();
        return;
      }
      trapTab(root, e);
    }
    function keepFocus(event: FocusEvent) {
      if (!active() || !(event.target instanceof Node) || root.contains(event.target)) return;
      if (
        event.target instanceof Element &&
        !scopes.some((scope) => scope.contains(event.target as Node)) &&
        event.target.closest('[role="listbox"], [role="menu"], [role="dialog"], dialog[open], [data-floating-portal]')
      ) {
        return;
      }
      focusFirst(root);
    }
    document.addEventListener('keydown', keydown);
    document.addEventListener('focusin', keepFocus);
    return () => {
      document.removeEventListener('keydown', keydown);
      document.removeEventListener('focusin', keepFocus);
      const restore = active();
      const idx = scopes.indexOf(root);
      if (idx !== -1) scopes.splice(idx, 1);
      if (!restore) return;
      queueMicrotask(() => {
        if (document.activeElement !== document.body && !root.contains(document.activeElement)) return;
        const parent = scopes.at(-1);
        if (previous instanceof HTMLElement && previous.isConnected && (!parent || parent.contains(previous))) {
          previous.focus({ preventScroll: true });
        }
        if (parent && !parent.contains(document.activeElement)) focusFirst(parent);
      });
    };
  }, [present, previous]);
  return (
    <div ref={ref} className="contents">
      {children}
    </div>
  );
}
