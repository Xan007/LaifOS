import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EASE_EDITORIAL, SPRING_SIDEBAR_PANEL } from '../../lib/motion';
import { AppSidebarContent } from './AppSidebarContent';
import type { AppSidebarData } from './AppSidebarTypes';
import type {
  SidebarExpandedLists,
  SidebarSectionKey,
  SidebarSectionsOpen,
} from './useAppSidebarState';
import './app-sidebar.css';

export function AppSidebar({
  data,
  collapsed,
  immersive,
  sectionsOpen,
  onToggleSection,
  expanded,
  onToggleExpanded,
  onCollapse,
  peeking,
  onEdgeEnter,
  onEdgeLeave,
  onPeekEnter,
  onPeekLeave,
  closePeek,
}: {
  data: AppSidebarData;
  collapsed: boolean;
  immersive: boolean;
  sectionsOpen: SidebarSectionsOpen;
  onToggleSection: (key: SidebarSectionKey) => void;
  expanded: SidebarExpandedLists;
  onToggleExpanded: (key: keyof SidebarExpandedLists) => void;
  onCollapse: () => void;
  peeking: boolean;
  onEdgeEnter: () => void;
  onEdgeLeave: () => void;
  onPeekEnter: () => void;
  onPeekLeave: () => void;
  closePeek: () => void;
}) {
  const reduced = useReducedMotion();

  // Two-beat choreography:
  // Collapse: inner content fades + shifts (-10px) slightly ahead of slot width closing.
  // Expand: slot opens with smooth spring while fixed-width 244px content glides in cleanly.
  const slotTransition = reduced
    ? { duration: 0.01 }
    : collapsed
      ? { duration: 0.22, delay: 0.03, ease: EASE_EDITORIAL }
      : SPRING_SIDEBAR_PANEL;

  const contentTransition = reduced
    ? { duration: 0.01 }
    : collapsed
      ? { duration: 0.14, ease: EASE_EDITORIAL }
      : {
          x: SPRING_SIDEBAR_PANEL,
          opacity: { duration: 0.18, delay: 0.04, ease: EASE_EDITORIAL },
        };

  const peekEnterTransition = reduced ? { duration: 0.01 } : SPRING_SIDEBAR_PANEL;
  const peekExitTransition = reduced
    ? { duration: 0.01 }
    : { duration: 0.15, ease: EASE_EDITORIAL };

  return (
    <>
      {/* Main docked sidebar slot (desktop >= 768px only) */}
      <motion.div
        initial={false}
        animate={{ width: collapsed ? 0 : 244 }}
        transition={slotTransition}
        data-sidebar-slot="desktop"
        data-collapsed={collapsed}
        className="relative z-30 hidden shrink-0 overflow-hidden md:block"
      >
        <aside
          aria-label="Navegación principal"
          inert={collapsed}
          className="app-sidebar-shell sticky top-0 h-svh w-[244px] min-w-[244px] shrink-0"
        >
          <motion.div
            initial={false}
            animate={
              collapsed
                ? { x: reduced ? 0 : -10, opacity: 0 }
                : { x: 0, opacity: 1 }
            }
            transition={contentTransition}
            className="h-full w-[244px] shrink-0"
          >
            <AppSidebarContent
              data={data}
              sectionsOpen={sectionsOpen}
              onToggleSection={onToggleSection}
              expanded={expanded}
              onToggleExpanded={onToggleExpanded}
              onCollapse={onCollapse}
              onNavigate={() => undefined}
              mode="desktop"
            />
          </motion.div>
        </aside>
      </motion.div>

      {/* Hover-peek trigger edge when collapsed (Notion pattern) */}
      {collapsed && !immersive && (
        <div
          aria-hidden="true"
          onPointerEnter={onEdgeEnter}
          onPointerLeave={onEdgeLeave}
          className="fixed inset-y-12 left-0 z-30 hidden w-3 md:block"
        />
      )}

      {/* Floating hover-peek overlay */}
      <AnimatePresence>
        {collapsed && !immersive && peeking && (
          <motion.aside
            key="sidebar-peek"
            aria-label="Navegación rápida"
            onPointerEnter={onPeekEnter}
            onPointerLeave={onPeekLeave}
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: -14, scale: 0.985 }}
            animate={{ opacity: 1, x: 0, scale: 1, transition: peekEnterTransition }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, x: -10, scale: 0.985, transition: peekExitTransition }}
            className="app-sidebar-peek fixed inset-y-3 left-3 z-40 hidden w-[244px] shrink-0 md:block"
          >
            <AppSidebarContent
              data={data}
              sectionsOpen={sectionsOpen}
              onToggleSection={onToggleSection}
              expanded={expanded}
              onToggleExpanded={onToggleExpanded}
              onCollapse={onCollapse}
              onNavigate={closePeek}
              mode="peek"
            />
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
