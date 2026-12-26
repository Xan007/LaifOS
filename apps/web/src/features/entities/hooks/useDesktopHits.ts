import { useEffect } from 'react';
import type { PlatformWindowControl } from '@laifos/platform';

export function useDesktopHits(control: PlatformWindowControl, active: boolean) {
  useEffect(() => {
    if (!active || !control.petHits) return;
    let previous = '';
    let previousProbes = '';
    let frame = 0,
      last = 0,
      lastProbe = 0;
    function report(now: number) {
      const menu = document.querySelector('.pet-menu');
      const lock = !!menu || !!document.querySelector('.pet[data-captured]');
      const petEls = Array.from(document.querySelectorAll<HTMLElement>('.pet:not([hidden])'));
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
      if (previous !== key) {
        previous = key;
        void control.petHits?.(rects, lock).catch(() => {
          previous = '';
        });
      }
      if (control.petProbes && now - lastProbe >= 55) {
        lastProbe = now;
        const probes = petEls.flatMap((el) => {
          const r = el.getBoundingClientRect();
          if (!r.width || !r.height) return [];
          const line = el.querySelector('.pet-line:not(:empty)')?.getBoundingClientRect();
          const isGrounded = el.dataset.supported === 'true';
          return [
            {
              x: Math.round(r.x),
              y: Math.round(r.y),
              width: Math.round(r.width),
              height: Math.round(r.height),
              supportY: isGrounded ? Math.round(r.bottom) : undefined,
              isGrounded,
              bubble: line && { x: line.x, y: line.y, width: line.width, height: line.height },
            },
          ];
        });
        const probeKey = JSON.stringify(probes);
        if (previousProbes !== probeKey) {
          previousProbes = probeKey;
          void control.petProbes(probes).catch(() => {
            previousProbes = '';
          });
        }
      }
    }
    function tick(now: number) {
      if (now - last >= 36) {
        last = now;
        report(now);
      }
      frame = requestAnimationFrame(tick);
    }
    const observer = new MutationObserver(() => report(performance.now()));
    observer.observe(document.getElementById('root')!, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['data-captured', 'hidden', 'data-supported'],
    });
    frame = requestAnimationFrame(tick);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [active, control]);
}
