import { LoadSurface } from '../../components/ui/LoadSurface';
import { motion, useIsPresent, usePresenceData } from 'motion/react';
import { timing } from '../../lib/motion';
import type { ViewId } from './navigation';
type ViewProps = React.ComponentProps<'section'> & {
  kind: ViewId;
  source?: { loading: boolean; loadFailed: boolean };
};

export function ViewTransition({ ref, className, children, kind, source }: ViewProps) {
  const present = useIsPresent();
  const direction: number = usePresenceData() ?? 0;
  return (
    <motion.section
      ref={ref}
      inert={!present}
      initial={{ opacity: 0, x: direction * 24, y: direction ? 0 : 5 }}
      animate={{ opacity: 1, x: 0, y: 0 }}
      exit={{ opacity: 0, x: direction * -16, y: direction ? 0 : -4, transition: timing.leave }}
      transition={direction ? timing.section : timing.quick}
      className={className}
    >
      {kind === 'plans' ? (
        children
      ) : (
        <LoadSurface kind={kind} loading={source?.loading} failed={source?.loadFailed}>
          {children}
        </LoadSurface>
      )}
    </motion.section>
  );
}
