import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { EASE_EDITORIAL } from '../../lib/motion';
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
  const transition = reduced
    ? { duration: 0.01 }
    : { duration: 0.22, ease: EASE_EDITORIAL };

  return (
    <>
      {/* Main docked sidebar slot (desktop >= 768px only) */}
      <motion.div
        initial={false}
        animate={{ width: collapsed ? 0 : 244 }}
        transition={transition}
        className="relative z-30 hidden shrink-0 md:block"
        style={{ overflow: collapsed ? 'hidden' : 'visible' }}
      >
        <motion.aside
          aria-label="Navegación principal"
          inert={collapsed}
          initial={false}
          animate={{ x: collapsed ? -244 : 0, opacity: collapsed ? 0 : 1 }}
          transition={transition}
          className="app-sidebar-shell sticky top-0 h-svh"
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
        </motion.aside>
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
            initial={reduced ? { opacity: 0 } : { opacity: 0, x: -16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, x: -12 }}
            transition={transition}
            className="app-sidebar-peek fixed inset-y-3 left-3 z-40 hidden md:block"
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
