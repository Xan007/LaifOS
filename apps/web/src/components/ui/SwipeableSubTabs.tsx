import { useEffect, useRef, type ReactNode } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { EASE_EDITORIAL } from '../../lib/motion';
import { useSubTabSwipe } from './hooks/useSubTabSwipe';

export interface SwipeableSubTabsProps<T extends string> {
  tabs: readonly T[];
  active: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
}

export function SwipeableSubTabs<T extends string>({
  tabs,
  active,
  onChange,
  disabled = false,
  className = '',
  children,
}: SwipeableSubTabsProps<T>) {
  const reduced = Boolean(useReducedMotion());
  const prevIndexRef = useRef(tabs.indexOf(active));
  const directionRef = useRef<1 | -1>(1);

  const currentIndex = tabs.indexOf(active);
  if (currentIndex !== prevIndexRef.current && currentIndex >= 0 && prevIndexRef.current >= 0) {
    directionRef.current = currentIndex > prevIndexRef.current ? 1 : -1;
  }
  useEffect(() => {
    if (currentIndex >= 0) prevIndexRef.current = currentIndex;
  }, [currentIndex]);

  const { dragX, handlers } = useSubTabSwipe({
    tabs,
    active,
    disabled,
    onChange: (next, dir) => {
      directionRef.current = dir;
      onChange(next);
    },
  });

  const enterX = reduced ? 0 : directionRef.current * 18;

  return (
    <motion.div
      {...handlers}
      style={{ x: dragX, touchAction: 'pan-y pinch-zoom' }}
      className={`min-h-[62svh] min-w-0 flex-1 ${className}`}
    >
      <motion.div
        key={active}
        initial={reduced ? { opacity: 0.85 } : { opacity: 0.72, x: enterX }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: reduced ? 0.12 : 0.2, ease: EASE_EDITORIAL }}
        className="min-w-0"
      >
        {children}
      </motion.div>
    </motion.div>
  );
}
