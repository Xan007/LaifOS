import {
  createContext,
  useContext,
  useMemo,
  useState,
  type FocusEventHandler,
  type MouseEventHandler,
  type PointerEventHandler,
  type ReactNode,
} from 'react';
import { ChevronRight } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  EASE_EDITORIAL,
  SPRING_SIDEBAR_CHEVRON,
  SPRING_SIDEBAR_HOVER,
  SPRING_SIDEBAR_PILL,
} from '../../lib/motion';

export type SidebarMode = 'desktop' | 'peek' | 'mobile' | 'sealed';

interface SidebarMotionContextValue {
  mode: SidebarMode;
  hoveredId: string | null;
  setHoveredId: (id: string | null) => void;
  activeLayoutId: string;
  hoverLayoutId: string | null;
}

const SidebarMotionContext = createContext<SidebarMotionContextValue>({
  mode: 'desktop',
  hoveredId: null,
  setHoveredId: () => undefined,
  activeLayoutId: 'laifos-sidebar-active',
  hoverLayoutId: 'laifos-sidebar-hover',
});

export function SidebarMotionProvider({
  mode,
  children,
}: {
  mode: SidebarMode;
  children: ReactNode;
}) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const value = useMemo<SidebarMotionContextValue>(() => {
    const activeLayoutId =
      mode === 'desktop' ? 'laifos-sidebar-active' : `laifos-sidebar-active-${mode}`;
    const hoverLayoutId =
      mode === 'mobile'
        ? null
        : mode === 'desktop'
          ? 'laifos-sidebar-hover'
          : `laifos-sidebar-hover-${mode}`;
    return { mode, hoveredId, setHoveredId, activeLayoutId, hoverLayoutId };
  }, [hoveredId, mode]);

  return (
    <SidebarMotionContext.Provider value={value}>
      <div
        className="flex h-full min-h-0 flex-col"
        onPointerLeave={() => {
          if (hoveredId !== null) setHoveredId(null);
        }}
      >
        {children}
      </div>
    </SidebarMotionContext.Provider>
  );
}

const ICON_NUDGE_Y = [0, -1.5, 0];
const ICON_NUDGE_TRANSITION = { duration: 0.22, ease: EASE_EDITORIAL } as const;
const TAP_TRANSITION = { duration: 0.1 } as const;

export function SidebarRow({
  rowId,
  active = false,
  icon,
  children,
  className = '',
  title,
  onClick,
  onPointerEnter,
  onFocus,
}: {
  rowId: string;
  active?: boolean;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
  title?: string;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  onPointerEnter?: PointerEventHandler<HTMLButtonElement>;
  onFocus?: FocusEventHandler<HTMLButtonElement>;
}) {
  const reduced = useReducedMotion();
  const { hoveredId, setHoveredId, activeLayoutId, hoverLayoutId } =
    useContext(SidebarMotionContext);

  const isHovered = hoverLayoutId !== null && hoveredId === rowId;
  const pillTransition = reduced ? { duration: 0.01 } : SPRING_SIDEBAR_PILL;
  const hoverTransition = reduced
    ? { duration: 0.01 }
    : {
        layout: SPRING_SIDEBAR_HOVER,
        opacity: { duration: 0.12, ease: EASE_EDITORIAL },
      };

  return (
    <motion.button
      type="button"
      title={title}
      data-motion-control="true"
      data-motion-pill="true"
      data-row-id={rowId}
      data-active={active}
      aria-current={active ? 'page' : undefined}
      whileTap={reduced ? undefined : { scale: 0.985 }}
      transition={TAP_TRANSITION}
      onClick={onClick}
      onFocus={onFocus}
      onPointerEnter={(event) => {
        if (hoverLayoutId && event.pointerType === 'mouse') {
          setHoveredId(rowId);
        }
        onPointerEnter?.(event);
      }}
      onPointerLeave={() => { if (isHovered) setHoveredId(null); }}
      onPointerMove={(event) => {
        if (hoverLayoutId && event.pointerType === 'mouse' && hoveredId !== rowId) {
          setHoveredId(rowId);
        }
      }}
      className={`sidebar-row ${className}`.trim()}
    >
      <AnimatePresence initial={false}>
        {isHovered && !active && hoverLayoutId && (
          <motion.span
            key="sidebar-hover-pill"
            layoutId={reduced ? undefined : hoverLayoutId}
            aria-hidden="true"
            data-sidebar-pill="hover"
            data-layout-id={hoverLayoutId}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={hoverTransition}
            className="sidebar-hover-pill pointer-events-none absolute inset-0 z-0 rounded-[inherit]"
          />
        )}
      </AnimatePresence>

      {active && (
        <motion.span
          layoutId={reduced ? undefined : activeLayoutId}
          aria-hidden="true"
          data-sidebar-pill="active"
          data-layout-id={activeLayoutId}
          transition={pillTransition}
          className="sidebar-active-pill pointer-events-none absolute inset-0 z-[1] rounded-[inherit] bg-[var(--bg-inset)]"
        >
          <span
            aria-hidden="true"
            data-sidebar-accent-bar="true"
            className="absolute top-1/2 left-0 h-3.5 w-[2px] -translate-y-1/2 rounded-full bg-[var(--accent)]"
          />
        </motion.span>
      )}

      <span className="relative z-10 flex min-w-0 flex-1 items-center gap-2">
        {icon && (
          <motion.span
            aria-hidden="true"
            initial={false}
            animate={active && !reduced ? { y: ICON_NUDGE_Y } : { y: 0 }}
            transition={ICON_NUDGE_TRANSITION}
            className="sidebar-row-icon inline-flex shrink-0 items-center justify-center"
          >
            {icon}
          </motion.span>
        )}
        {children}
      </span>
    </motion.button>
  );
}

export function SidebarChevron({
  open,
  size = 13,
}: {
  open: boolean;
  size?: number;
}) {
  const reduced = useReducedMotion();
  return (
    <motion.span
      aria-hidden="true"
      initial={false}
      animate={{ rotate: open ? 90 : 0 }}
      transition={reduced ? { duration: 0.01 } : SPRING_SIDEBAR_CHEVRON}
      className="inline-flex shrink-0 items-center justify-center"
    >
      <ChevronRight size={size} />
    </motion.span>
  );
}
