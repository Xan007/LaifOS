import type { ReactNode } from 'react';
import { timing } from '../../lib/motion';
import { useIsImmersive } from '../../lib/immersive-mode';
import { useIsDesktop } from './FocusWorkspaceLayout';
import { useAppSidebarState } from './useAppSidebarState';
import {
  useCreateWorkspaceShellValue,
  WorkspaceShellContext,
} from './WorkspaceHeaderContext';
import { WorkspaceTopHeader } from './WorkspaceTopHeader';
import { AppSidebar } from './AppSidebar';
import type { AppSidebarData } from './AppSidebarTypes';

export function UnifiedAppFrame({
  sidebar,
  mobileHeader,
  notices,
  moving = false,
  outside,
  children,
}: {
  sidebar: AppSidebarData;
  mobileHeader: ReactNode;
  notices?: ReactNode;
  moving?: boolean;
  outside?: ReactNode;
  children: ReactNode;
}) {
  const isDesktop = useIsDesktop();
  const immersive = useIsImmersive();
  const state = useAppSidebarState({ isDesktop, immersive });
  const shellValue = useCreateWorkspaceShellValue({
    isDesktop,
    collapsed: state.collapsed,
    effectiveCollapsed: state.effectiveCollapsed,
    immersive,
    toggleCollapsed: state.toggleCollapsed,
    setTempAutoCollapsed: state.setTempAutoCollapsed,
  });

  return (
    <WorkspaceShellContext.Provider value={shellValue}>
      <div className="relative min-h-svh overflow-x-clip">
        <div
          className="aura-layer"
          aria-hidden="true"
          data-moving={moving}
          style={{ animationDuration: `${timing.drift.duration}s` }}
        />

        <div className="relative z-10 flex min-h-svh w-full">
          <AppSidebar
            data={sidebar}
            collapsed={state.effectiveCollapsed}
            immersive={immersive}
            sectionsOpen={state.sectionsOpen}
            onToggleSection={state.toggleSection}
            expanded={state.expanded}
            onToggleExpanded={state.toggleExpandedList}
            onCollapse={state.toggleCollapsed}
            peeking={state.peeking}
            onEdgeEnter={state.onEdgeEnter}
            onEdgeLeave={state.onEdgeLeave}
            onPeekEnter={state.onPeekEnter}
            onPeekLeave={state.onPeekLeave}
            closePeek={state.closePeek}
          />

          <div className="app-frame flex min-h-svh min-w-0 flex-1 flex-col">
            {/* Mobile compact top bar (< 768px only) */}
            <div className="px-4 sm:px-6 md:hidden">{mobileHeader}</div>

            {/* Single unified desktop top bar (>= 768px only, fixed 48px) */}
            <WorkspaceTopHeader />

            <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] sm:px-6 md:px-8 md:pb-12">
              {notices}
              {children}
            </div>
          </div>
        </div>

        {outside}
      </div>
    </WorkspaceShellContext.Provider>
  );
}
