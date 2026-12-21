import { useLayoutEffect, useRef } from 'react';

// Keep every sample, but rasterize once per frame. Flush before committing a stroke.
export function useFrameBatch() {
  const frame = useRef<number | null>(null);
  const pending = useRef<(() => void) | null>(null);

  function cancel() {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
    pending.current = null;
  }

  function flush() {
    const render = pending.current;
    cancel();
    render?.();
  }

  function schedule(render: () => void) {
    pending.current = render;
    frame.current ??= requestAnimationFrame(flush);
  }

  useLayoutEffect(() => cancel, []);
  return { schedule, flush, cancel };
}
