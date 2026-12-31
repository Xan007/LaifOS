import { useLayoutEffect, useRef, useState } from 'react';
import { SECTIONS, type ViewId } from '../navigation';

const tabIndex = (id: ViewId) => SECTIONS.findIndex((section) => section.id === id);

export function useSections(initial: ViewId = 'today') {
  const [{ view, direction, restore }, setSection] = useState<{
    view: ViewId;
    direction: number;
    restore: boolean;
  }>({
    view: initial,
    direction: 0,
    restore: false,
  });
  const offsets = useRef<Partial<Record<ViewId, number>>>({});
  const previous = useRef(view);

  function setView(next: ViewId, restore = false) {
    const mobile = window.matchMedia('(width < 48rem)').matches;
    if (mobile) offsets.current[view] = window.scrollY;
    const direction = mobile && tabIndex(next) >= 0 && tabIndex(view) >= 0 ? Math.sign(tabIndex(next) - tabIndex(view)) : 0;
    setSection({ view: next, direction, restore });
  }

  function selectTab(next: ViewId) {
    if (view === next) {
      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
    }
    setView(next, true);
  }

  useLayoutEffect(() => {
    if (previous.current === view) return;
    previous.current = view;
    if (window.matchMedia('(width < 48rem)').matches) {
      window.scrollTo({ top: restore ? (offsets.current[view] ?? 0) : 0, behavior: 'instant' });
    }
  }, [view, restore]);

  return { view, direction, setView, selectTab };
}
