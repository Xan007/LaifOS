import { useLayoutEffect, useState } from 'react';
import { useAnimate, useReducedMotion } from 'motion/react';
import { beats, springs, staggerDelay } from '../../lib/motion';

// A new app load starts a new entrance. Returning from another view stays instant.
let opened = false;

export function useTodayEntrance() {
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const reduced = useReducedMotion();
  const [first] = useState(() => !opened);

  useLayoutEffect(() => {
    opened = true;
    if (!first || reduced || !scope.current) return;
    const sections = scope.current.querySelectorAll<HTMLElement>(
      '.workspace-header, .day-phrase, .day-limits > div, .day-agenda, [data-today-list]',
    );
    sections.forEach((section, i) => {
      animate(section, { opacity: [0, 1], y: [i === 0 ? 5 : 12, 0] },
        { ...beats.settle, delay: staggerDelay(i, .048, .24) });
    });
    const quote = scope.current.querySelector<HTMLElement>('.day-quote');
    if (quote) animate(quote, { rotate: [-12, 0], scale: [.68, 1] },
      { ...springs.gentle, delay: .12 });
    const segments = scope.current.querySelectorAll<HTMLElement>('[role="progressbar"] > span');
    segments.forEach((segment, i) => {
      animate(segment, { scaleX: [0, 1] }, { ...beats.slide, delay: .22 + staggerDelay(i, .016, .32) });
    });
  }, [animate, first, reduced, scope]);

  return scope;
}
