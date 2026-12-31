import { LoadSurface } from '../../components/ui/LoadSurface';
import { timing, loadingMotion } from '../../lib/motion';
import { motion, useIsPresent, useReducedMotion } from 'motion/react';
import type { SkeletonKind } from '../../components/ui/Skeleton';

type ViewProps = React.ComponentProps<'section'> & {
  kind: SkeletonKind;
  source?: { loading: boolean; loadFailed: boolean };
};

const enterTransition = timing.quick;
const exitTransition = timing.leave;

export function ViewTransition({ ref, className, children, kind, source }: ViewProps) {
  const present = useIsPresent();
  const reduced = useReducedMotion();
  return (
    <motion.section
      ref={ref}
      inert={!present}
      initial={reduced ? false : { opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, transition: exitTransition }}
      transition={enterTransition}
      className={className}
    >
      {kind === 'plans' ? children : (
        <LoadSurface kind={kind} defer showDelayMs={loadingMotion.delayMs} loading={source?.loading} failed={source?.loadFailed}>
          {children}
        </LoadSurface>
      )}
    </motion.section>
  );
}
