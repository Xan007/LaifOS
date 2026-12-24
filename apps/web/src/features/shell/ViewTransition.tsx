import { LoadSurface } from '../../components/ui/LoadSurface';
import { motion, useIsPresent, useReducedMotion } from 'motion/react';
import type { ViewId } from './navigation';

type ViewProps = React.ComponentProps<'section'> & {
  kind: ViewId;
  source?: { loading: boolean; loadFailed: boolean };
};

const enterTransition = { duration: 0.14, ease: [0.22, 1, 0.36, 1] as const };
const exitTransition = { duration: 0.1, ease: [0.4, 0, 1, 1] as const };

export function ViewTransition({ ref, className, children, kind, source }: ViewProps) {
  const present = useIsPresent();
  const reduced = useReducedMotion();
  if (kind === 'plans') {
    return (
      <motion.section
        ref={ref}
        inert={!present}
        initial={{ opacity: 0, y: reduced ? 0 : 4 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, transition: exitTransition }}
        transition={enterTransition}
        className={className}
      >
        {children}
      </motion.section>
    );
  }
  return (
    <motion.section
      ref={ref}
      inert={!present}
      initial={false}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: exitTransition }}
      className={className}
    >
      <LoadSurface kind={kind} loading={source?.loading} failed={source?.loadFailed}>
        {children}
      </LoadSurface>
    </motion.section>
  );
}
