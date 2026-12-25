import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Home, Loader2, PanelLeftClose, Search } from 'lucide-react';
import { EASE_EDITORIAL } from '../../lib/motion';
import { IconButton } from '../ui/Controls';
import { AppSidebarFooter } from './AppSidebarFooter';
import { AppSidebarSections } from './AppSidebarSections';
import type { AppSidebarData } from './AppSidebarTypes';
import type {
  SidebarExpandedLists,
  SidebarSectionKey,
  SidebarSectionsOpen,
} from './useAppSidebarState';
import './app-sidebar.css';

function SidebarContent({
  data,
  sectionsOpen,
  onToggleSection,
  expanded,
  onToggleExpanded,
  onCollapse,
  onNavigate,
  isPeek = false,
}: {
  data: AppSidebarData;
  sectionsOpen: SidebarSectionsOpen;
  onToggleSection: (key: SidebarSectionKey) => void;
  expanded: SidebarExpandedLists;
  onToggleExpanded: (key: keyof SidebarExpandedLists) => void;
  onCollapse: () => void;
  onNavigate: () => void;
  isPeek?: boolean;
}) {
  const todayActive = data.simpleView || data.view === 'today';
  const showHeaderSync =
    data.syncIndicator?.state === 'syncing' || data.syncIndicator?.state === 'error';

  return (
    <div className="flex h-full flex-col">
      {/* Zone 1: Fixed 48px Header */}
      <div className="flex h-12 shrink-0 items-center justify-between gap-2 px-3">
        <button
          type="button"
          onClick={() => {
            onNavigate();
            data.onSelectToday();
          }}
          className="inline-flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-1 text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)] outline-none focus-visible:underline focus-visible:underline-offset-4"
        >
          <span>LaifOS</span>
          {showHeaderSync &&
            (data.syncIndicator?.state === 'syncing' ? (
              <Loader2
                size={12}
                aria-label={data.syncIndicator.label}
                className="animate-spin text-[var(--accent)]"
              />
            ) : (
              <span
                aria-label={data.syncIndicator?.label}
                title={data.syncIndicator?.label}
                className="size-1.5 rounded-full bg-[var(--danger)]"
              />
            ))}
        </button>

        {!isPeek && (
          <IconButton
            type="button"
            onClick={onCollapse}
            aria-label="Ocultar barra lateral"
            title="Ocultar barra lateral (Ctrl+\)"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
          >
            <PanelLeftClose size={16} />
          </IconButton>
        )}
      </div>

      {/* Zone 2: Quick Search + Hoy */}
      <div className="shrink-0 space-y-1.5 px-2.5 pb-2">
        <button
          type="button"
          onClick={() => {
            onNavigate();
            data.onOpenSearch();
          }}
          className="flex h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-lg border border-[var(--line)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)]"
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <Search size={13} className="shrink-0 text-[var(--ink-faint)]" />
            <span className="truncate">Buscar o preguntar</span>
          </span>
          <kbd className="shrink-0 font-sans text-[10px] font-medium text-[var(--ink-faint)]">
            Ctrl+K
          </kbd>
        </button>

        <button
          type="button"
          data-active={todayActive}
          aria-current={todayActive ? 'page' : undefined}
          onClick={() => {
            onNavigate();
            data.onSelectToday();
          }}
          className="sidebar-row sidebar-row--primary"
        >
          <Home size={16} className="shrink-0" />
          <span className="truncate">Hoy</span>
        </button>
      </div>

      {/* Zone 3: Collapsible sections (independent scroll) */}
      <AppSidebarSections
        data={data}
        sectionsOpen={sectionsOpen}
        onToggleSection={onToggleSection}
        expanded={expanded}
        onToggleExpanded={onToggleExpanded}
        onNavigate={onNavigate}
      />

      {/* Zone 4: Pinned Footer */}
      <AppSidebarFooter data={data} onNavigate={onNavigate} />
    </div>
  );
}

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
          <SidebarContent
            data={data}
            sectionsOpen={sectionsOpen}
            onToggleSection={onToggleSection}
            expanded={expanded}
            onToggleExpanded={onToggleExpanded}
            onCollapse={onCollapse}
            onNavigate={() => undefined}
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
            <SidebarContent
              data={data}
              sectionsOpen={sectionsOpen}
              onToggleSection={onToggleSection}
              expanded={expanded}
              onToggleExpanded={onToggleExpanded}
              onCollapse={onCollapse}
              onNavigate={closePeek}
              isPeek
            />
          </motion.aside>
        )}
      </AnimatePresence>
    </>
  );
}
