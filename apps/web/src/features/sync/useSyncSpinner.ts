import { useCallback, useEffect, useRef, useState } from 'react';

const HEADER_SPINNER_DELAY_MS = 900;

/**
 * Delays showing the global header sync spinner for fast background checks,
 * while revealing it immediately for explicit user-triggered syncs or slow transfers.
 */
export function useSyncSpinner(delayMs: number = HEADER_SPINNER_DELAY_MS) {
  const [visible, setVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const start = useCallback(
    (immediate = false) => {
      clear();
      if (immediate) {
        setVisible(true);
        return;
      }
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        setVisible(true);
      }, delayMs);
    },
    [clear, delayMs],
  );

  const stop = useCallback(() => {
    clear();
    setVisible(false);
  }, [clear]);

  useEffect(() => clear, [clear]);

  return { visible, start, stop };
}
