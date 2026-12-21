import { useEffect } from 'react';
import type { PlatformWindowControl } from '@laifos/platform';

export function useDesktopHits(control: PlatformWindowControl, active: boolean) {
  useEffect(() => {
    if (!active || !control.petHits) return;
    let previous = '';
    let frame = 0,
      last = 0;
    function report() {
      const menu = document.querySelector('.pet-menu');
      const lock = !!menu || !!document.querySelector('.pet[data-captured]');
      const rects = Array.from(
        document.querySelectorAll<HTMLElement>('.pet:not([hidden]),.pet-menu,.pet-control'),
      ).flatMap((el) => {
        if (el.style.pointerEvents === 'none') return [];
        const r = el.getBoundingClientRect();
        const pad = el.classList.contains('pet') ? 7 : 0;
        return r.width && r.height
          ? [
              {
                x: Math.floor(r.x) - pad,
                y: Math.floor(r.y) - pad,
                width: Math.ceil(r.width) + pad * 2,
                height: Math.ceil(r.height) + pad * 2,
              },
            ]
          : [];
      });
      const key = JSON.stringify([lock, rects]);
      if (previous === key) return;
      previous = key;
      void control.petHits?.(rects, lock).catch(() => {
        previous = '';
      });
    }
    function tick(now: number) {
      if (now - last >= 36) {
        last = now;
        report();
      }
      frame = requestAnimationFrame(tick);
    }
    const observer = new MutationObserver(report);
    observer.observe(document.getElementById('root')!, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-captured', 'hidden'],
    });
    frame = requestAnimationFrame(tick);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [active, control]);
}
