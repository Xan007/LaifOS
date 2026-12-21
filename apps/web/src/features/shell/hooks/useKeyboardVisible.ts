import { useEffect, useState } from 'react';

let restingHeight = 0;
let restingWidth = 0;

function readViewport() {
  const vv = window.visualViewport;
  const height = vv ? vv.height : window.innerHeight;
  const width = vv ? vv.width : window.innerWidth;
  const offsetTop = vv ? vv.offsetTop : 0;
  const scale = vv ? vv.scale : 1;
  return { height, width, offsetTop, scale };
}

function isEditingElement() {
  return Boolean(
    document.activeElement?.matches(
      'textarea, input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]), [contenteditable=true]',
    ),
  );
}

/**
 * Tracks live visualViewport metrics and keyboard visibility.
 * Uses a closed-keyboard baseline height so detection works BOTH with
 * `interactive-widget=resizes-content` (Android Chrome shrinks innerHeight)
 * and without it (iOS Safari only shrinks visualViewport.height).
 */
export function useViewportState() {
  const [state, setState] = useState(() => {
    if (typeof window === 'undefined') {
      return { height: 0, offsetTop: 0, keyboardOpen: false };
    }
    const { height, width, offsetTop } = readViewport();
    if (!restingHeight || Math.abs(width - restingWidth) > 40) {
      restingHeight = Math.max(height, window.innerHeight);
      restingWidth = width;
    }
    return { height, offsetTop, keyboardOpen: false };
  });

  useEffect(() => {
    const vv = window.visualViewport;
    let frame = 0;

    const measure = () => {
      const { height, width, offsetTop, scale } = readViewport();
      const editing = isEditingElement();
      if (Math.abs(width - restingWidth) > 40) {
        restingWidth = width;
        restingHeight = Math.max(height, window.innerHeight);
      } else if (!editing && scale === 1) {
        restingHeight = Math.max(restingHeight, height, window.innerHeight);
      }
      const keyboardOpen = editing && scale === 1 && restingHeight - height > 120;
      setState((prev) =>
        Math.abs(prev.height - height) < 1 &&
        Math.abs(prev.offsetTop - offsetTop) < 1 &&
        prev.keyboardOpen === keyboardOpen
          ? prev
          : { height, offsetTop, keyboardOpen },
      );
    };

    const schedule = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(measure);
    };

    measure();
    vv?.addEventListener('resize', schedule);
    vv?.addEventListener('scroll', schedule);
    window.addEventListener('resize', schedule);
    document.addEventListener('focusin', schedule);
    document.addEventListener('focusout', schedule);
    return () => {
      window.cancelAnimationFrame(frame);
      vv?.removeEventListener('resize', schedule);
      vv?.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('focusin', schedule);
      document.removeEventListener('focusout', schedule);
    };
  }, []);

  return state;
}

export function useKeyboardVisible() {
  const { keyboardOpen } = useViewportState();
  useEffect(() => {
    document.documentElement.dataset.keyboard = keyboardOpen ? 'open' : 'closed';
    return () => {
      delete document.documentElement.dataset.keyboard;
    };
  }, [keyboardOpen]);
  return keyboardOpen;
}
