import { Suspense, useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { loadingMotion, timing } from '../../lib/motion';
import { useDelayedLoading } from './hooks/useDelayedLoading';
import { Skeleton, type SkeletonKind } from './Skeleton';

// A suspended child does not run layout effects until it can actually paint.
function Ready({ reveal }: { reveal: (value: boolean) => void }) {
  useLayoutEffect(() => {
    reveal(true);
  }, [reveal]);
  return null;
}

type Props = {
  kind: SkeletonKind;
  loading?: boolean;
  failed?: boolean;
  children: ReactNode;
};

export function LoadSurface({ kind, loading, failed, children }: Props) {
  const [ready, reveal] = useState(false);
  const reduced = useReducedMotion();

  useEffect(() => {
    reveal(false);
  }, [kind]);

  const rawPending = !failed && (Boolean(loading) || !ready);
  const showSkeleton = useDelayedLoading(rawPending, { showDelayMs: 120, minDisplayMs: 220 });

  return (
    <div className="relative flex min-h-0 w-full min-w-0 flex-1 flex-col" aria-busy={rawPending}>
      <AnimatePresence initial={false}>
        {showSkeleton && (
          <motion.div
            key="placeholder"
            className="pointer-events-none absolute inset-x-0 top-0 z-10 min-h-48 overflow-clip bg-[var(--bg-canvas)]"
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
        !loading && (
          <Suspense fallback={null}>
            <motion.div
              key="content"
              className="flex min-h-0 min-w-0 flex-1 flex-col"
              initial={{ opacity: 0, y: reduced ? 0 : loadingMotion.rise }}
              animate={{ opacity: showSkeleton ? 0 : 1, y: 0 }}
              transition={timing.section}
            >
              <Ready reveal={reveal} />
              {children}
            </motion.div>
          </Suspense>
        )
      )}
    </div>
  );
}
