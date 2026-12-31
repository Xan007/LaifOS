import { Suspense, startTransition, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { timing, loadingMotion } from '../../lib/motion';
import { useDelayedLoading } from './hooks/useDelayedLoading';
import { Skeleton, type SkeletonKind } from './Skeleton';

// A suspended child does not run layout effects until it can actually paint.
function Ready({ kind, onReady }: { kind: SkeletonKind; onReady: (k: SkeletonKind | null) => void }) {
  useLayoutEffect(() => {
    onReady(kind);
    // Suspense cleans up layout effects when an already visible tree suspends again.
    return () => onReady(null);
  }, [kind, onReady]);
  return null;
}

type Props = {
  kind: SkeletonKind;
  loading?: boolean;
  failed?: boolean;
  defer?: boolean;
  showDelayMs?: number;
  minDisplayMs?: number;
  children: ReactNode;
};

export function LoadSurface({
  kind,
  loading = false,
  failed = false,
  defer = false,
  showDelayMs = defer ? 0 : loadingMotion.delayMs,
  minDisplayMs = 200,
  children,
}: Props) {
  const reduced = useReducedMotion();
  const [readyKind, setReadyKind] = useState<SkeletonKind | null>(null);
  // A kind change may be a tab switch inside an editor. Defer only its first mount.
  const [mounted, setMounted] = useState(!defer);

  const shouldMount = !failed && !loading && (!defer || mounted);
  const ready = readyKind === kind;
  const rawPending = !failed && (loading || !ready);
  const delayedPending = useDelayedLoading(showDelayMs > 0 && rawPending, { showDelayMs, minDisplayMs });
  const showSkeleton = !failed && (showDelayMs <= 0 ? rawPending : delayedPending);

  useEffect(() => {
    if (!defer || failed || loading || mounted) return;
    const frame = window.requestAnimationFrame(() => {
      startTransition(() => setMounted(true));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [defer, failed, loading, kind, mounted]);

  return (
    <div className="relative flex min-h-0 w-full min-w-0 flex-1 flex-col" aria-busy={rawPending || showSkeleton}>
      <AnimatePresence initial={false} mode="popLayout">
        {showSkeleton && (
          <motion.div
            key="placeholder"
            className="pointer-events-none relative z-10 min-h-48 overflow-clip"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduced ? { duration: 0 } : timing.leave}
          >
            <Skeleton kind={kind} immediate />
          </motion.div>
        )}
      </AnimatePresence>
      {failed ? (
        <p role="alert" className="py-4 text-sm">
          No se pudo leer esta sección. Vuelve a abrir la bóveda para intentarlo de nuevo.
        </p>
      ) : (
        shouldMount && (
          <Suspense fallback={null}>
            <motion.div
              key="content"
              inert={showSkeleton}
              style={showSkeleton ? { position: 'absolute', insetInline: 0, visibility: 'hidden' } : undefined}
              className="flex min-h-0 min-w-0 flex-1 flex-col"
              initial={false}
              animate={{ opacity: showSkeleton ? 0 : 1 }}
              transition={reduced ? { duration: 0 } : timing.section}
            >
              <Ready kind={kind} onReady={setReadyKind} />
              {children}
            </motion.div>
          </Suspense>
        )
      )}
    </div>
  );
}
