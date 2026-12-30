import { Suspense, startTransition, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { timing } from '../../lib/motion';
import { useDelayedLoading } from './hooks/useDelayedLoading';
import { Skeleton, type SkeletonKind } from './Skeleton';

// A suspended child does not run layout effects until it can actually paint.
function Ready({ kind, onReady }: { kind: SkeletonKind; onReady: (k: SkeletonKind) => void }) {
  useLayoutEffect(() => {
    onReady(kind);
  }, [kind, onReady]);
  return null;
}

type Props = {
  kind: SkeletonKind;
  loading?: boolean;
  failed?: boolean;
  defer?: boolean;
  children: ReactNode;
};

export function LoadSurface({ kind, loading = false, failed = false, defer = false, children }: Props) {
  const [readyKind, setReadyKind] = useState<SkeletonKind | null>(null);
  const [mountedKind, setMountedKind] = useState<SkeletonKind | null>(defer ? null : kind);

  const shouldMount = !failed && !loading && (!defer || mountedKind === kind);
  const ready = readyKind === kind;
  const rawPending = !failed && (loading || !ready);
  const delayedPending = useDelayedLoading(defer ? false : rawPending, { showDelayMs: 120, minDisplayMs: 200 });
  const showSkeleton = defer ? rawPending : delayedPending;

  useEffect(() => {
    if (!defer || failed || loading || mountedKind === kind) return;
    const frame = window.requestAnimationFrame(() => {
      startTransition(() => setMountedKind(kind));
    });
    return () => window.cancelAnimationFrame(frame);
  }, [defer, failed, loading, kind, mountedKind]);

  return (
    <div className="relative flex min-h-0 w-full min-w-0 flex-1 flex-col" aria-busy={rawPending}>
      <AnimatePresence initial={false}>
        {showSkeleton && (
          <motion.div
            key="placeholder"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 min-h-48 overflow-clip"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={timing.leave}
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
              className="flex min-h-0 min-w-0 flex-1 flex-col"
              initial={false}
              animate={{ opacity: showSkeleton ? 0 : 1 }}
              transition={timing.section}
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
