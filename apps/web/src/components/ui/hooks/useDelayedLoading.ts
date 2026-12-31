import { useEffect, useRef, useState } from 'react';

export interface DelayedLoadingOptions {
  showDelayMs?: number;
  minDisplayMs?: number;
}

/**
 * Anti-flicker loading state:
 * - Suppresses skeletons for fast (<120ms) cache reads.
 * - Once shown, keeps the skeleton visible for at least minDisplayMs (~220ms)
 *   so the Skeleton -> Content handoff feels calm and never flashes.
 */
export function useDelayedLoading(
  loading: boolean,
  { showDelayMs = 120, minDisplayMs = 220 }: DelayedLoadingOptions = {},
): boolean {
  const [visible, setVisible] = useState(false);
  const shownAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (loading) {
      if (visible) return;
      const timer = window.setTimeout(() => {
        shownAtRef.current = Date.now();
        setVisible(true);
      }, showDelayMs);
      return () => window.clearTimeout(timer);
    }

    if (!visible) return;
    const elapsed = shownAtRef.current !== null ? Date.now() - shownAtRef.current : minDisplayMs;
    const remaining = Math.max(0, minDisplayMs - elapsed);
    if (remaining === 0) {
      shownAtRef.current = null;
      setVisible(false);
      return;
    }
    const timer = window.setTimeout(() => {
      shownAtRef.current = null;
      setVisible(false);
    }, remaining);
    return () => window.clearTimeout(timer);
  }, [loading, visible, showDelayMs, minDisplayMs]);

  return visible;
}
