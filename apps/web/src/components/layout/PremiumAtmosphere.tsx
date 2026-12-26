import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useReducedMotion } from 'motion/react';
import { useIsImmersive } from '../../lib/immersive-mode';
import '../../styles/premium-atmosphere.css';

const REDUCED_MOTION_QUERY = '(prefers-reduced-motion: reduce)';
const DESKTOP_HOVER_QUERY = '(hover: hover) and (pointer: fine)';

function subscribeDocumentHidden(cb: () => void): () => void {
  if (typeof document === 'undefined' || typeof document.addEventListener !== 'function') {
    return () => undefined;
  }
  document.addEventListener('visibilitychange', cb);
  return () => document.removeEventListener('visibilitychange', cb);
}

function getDocumentHidden(): boolean {
  if (typeof document === 'undefined') return false;
  return Boolean(document.hidden || document.visibilityState === 'hidden');
}

function subscribeReducedMotionQuery(cb: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return () => undefined;
  }
  const mql = window.matchMedia(REDUCED_MOTION_QUERY);
  mql.addEventListener?.('change', cb);
  return () => mql.removeEventListener?.('change', cb);
}

function getReducedMotionQuery(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return Boolean(window.matchMedia(REDUCED_MOTION_QUERY).matches);
}

export function shouldPauseAtmosphere({
  paused = false,
  immersive = false,
  documentHidden = false,
  reducedMotion = false,
}: {
  paused?: boolean;
  immersive?: boolean;
  documentHidden?: boolean;
  reducedMotion?: boolean;
}): boolean {
  return Boolean(paused || immersive || documentHidden || reducedMotion);
}

/**
 * Fixed rear living OKLCH atmospheric canvas.
 * Driven live by --hue-a/--chroma-a (Ambiente) and --hue-b/--chroma-b (Acento).
 * 100% GPU composited (pre-softened radial gradients + transform/opacity + 128x128 tiled grain).
 * Auto-pauses when tab is hidden, in immersive modes, or under prefers-reduced-motion.
 */
export function PremiumAtmosphere({
  paused = false,
  interactive = true,
}: {
  paused?: boolean;
  interactive?: boolean;
}) {
  const motionReduced = useReducedMotion();
  const queryReduced = useSyncExternalStore(
    subscribeReducedMotionQuery,
    getReducedMotionQuery,
    getReducedMotionQuery,
  );
  const documentHidden = useSyncExternalStore(
    subscribeDocumentHidden,
    getDocumentHidden,
    getDocumentHidden,
  );
  const immersive = useIsImmersive();

  const reducedMotion = Boolean(motionReduced || queryReduced);
  const isPaused = shouldPauseAtmosphere({
    paused,
    immersive,
    documentHidden,
    reducedMotion,
  });

  const pointerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = pointerRef.current;
    if (!el || !interactive || isPaused || typeof window === 'undefined') {
      if (el) el.dataset.active = 'false';
      return;
    }
    if (typeof window.matchMedia !== 'function' || !window.matchMedia(DESKTOP_HOVER_QUERY).matches) {
      el.dataset.active = 'false';
      return;
    }

    let rafId: number | null = null;
    let hasPosition = false;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;

    const stopLoop = () => {
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = () => {
      rafId = null;
      const dx = targetX - currentX;
      const dy = targetY - currentY;
      if (Math.hypot(dx, dy) < 0.4) {
        currentX = targetX;
        currentY = targetY;
        el.style.setProperty('--atmo-ptr-x', `${currentX.toFixed(1)}px`);
        el.style.setProperty('--atmo-ptr-y', `${currentY.toFixed(1)}px`);
        return;
      }
      currentX += dx * 0.085;
      currentY += dy * 0.085;
      el.style.setProperty('--atmo-ptr-x', `${currentX.toFixed(1)}px`);
      el.style.setProperty('--atmo-ptr-y', `${currentY.toFixed(1)}px`);
      rafId = window.requestAnimationFrame(tick);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse') return;
      targetX = event.clientX;
      targetY = event.clientY;
      if (!hasPosition) {
        hasPosition = true;
        currentX = targetX;
        currentY = targetY;
        el.style.setProperty('--atmo-ptr-x', `${currentX.toFixed(1)}px`);
        el.style.setProperty('--atmo-ptr-y', `${currentY.toFixed(1)}px`);
      }
      el.dataset.active = 'true';
      if (rafId === null) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onDeactivate = () => {
      stopLoop();
      el.dataset.active = 'false';
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.documentElement.addEventListener('pointerleave', onDeactivate);
    window.addEventListener('blur', onDeactivate);

    return () => {
      stopLoop();
      el.dataset.active = 'false';
      window.removeEventListener('pointermove', onPointerMove);
      document.documentElement.removeEventListener('pointerleave', onDeactivate);
      window.removeEventListener('blur', onDeactivate);
    };
  }, [interactive, isPaused]);

  return (
    <div
      aria-hidden="true"
      data-atmosphere="premium"
      data-paused={String(isPaused)}
      data-reduced-motion={String(reducedMotion)}
      data-immersive={String(immersive)}
      data-document-hidden={String(documentHidden)}
      className="premium-atmosphere fixed inset-0 -z-10 pointer-events-none overflow-hidden select-none"
    >
      <div className="atmosphere-orb atmosphere-orb--primary" />
      <div className="atmosphere-orb atmosphere-orb--accent" />
      <div className="atmosphere-orb atmosphere-orb--depth" />
      <div className="atmosphere-top-veil" />
      {interactive && <div ref={pointerRef} className="atmosphere-pointer" data-active="false" />}
      <div className="atmosphere-grain" />
    </div>
  );
}
