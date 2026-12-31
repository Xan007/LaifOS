import { useEffect, useState, type ReactNode } from 'react';
import { useIsImmersive } from '../../lib/immersive-mode';
import { useIsDesktop } from './FocusWorkspaceLayout';
import { useAppSidebarState } from './useAppSidebarState';
import {
  useCreateWorkspaceShellValue,
  useWorkspaceHeaderSnapshot,
  useWorkspaceShell,
  WorkspaceShellContext,
} from './WorkspaceHeaderContext';
import { WorkspaceTopHeader } from './WorkspaceTopHeader';
import { MobileWorkspaceHeader } from './MobileWorkspaceHeader';
import { MobileSidebarDrawer } from './MobileSidebarDrawer';
import { AppSidebar } from './AppSidebar';
import { PremiumAtmosphere } from './PremiumAtmosphere';
import type { AppSidebarData } from './AppSidebarTypes';

function WorkspaceLeftPanelSlot() {
  const { isDesktop, immersive } = useWorkspaceShell();
  const { leftPanel } = useWorkspaceHeaderSnapshot();
  if (!isDesktop || immersive || !leftPanel) return null;
  return <>{leftPanel}</>;
}

export function UnifiedAppFrame({
  sidebar, docked,
  minimalChrome = false,
  autoCollapseSidebar = false,
  mobileHeader,
  notices,
  outside,
  children,
}: {
  sidebar: AppSidebarData;
  docked?: boolean;
  minimalChrome?: boolean;
  autoCollapseSidebar?: boolean;
  mobileHeader?: ReactNode;
  notices?: ReactNode;
  outside?: ReactNode;
  children: ReactNode;
}) {
  const isDesktop = useIsDesktop();
  const immersive = useIsImmersive();
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const hideChrome = immersive || minimalChrome;
  const state = useAppSidebarState({ isDesktop, immersive: hideChrome });
  const { setTempAutoCollapsed } = state;

  useEffect(() => {
    if (isDesktop || hideChrome) setMobileDrawerOpen(false);
  }, [hideChrome, isDesktop]);

  useEffect(() => {
    setTempAutoCollapsed(autoCollapseSidebar);
    return () => setTempAutoCollapsed(false);
  }, [autoCollapseSidebar, setTempAutoCollapsed]);

  const collapsed = state.effectiveCollapsed || !!docked || hideChrome;
  const shellValue = useCreateWorkspaceShellValue({
    isDesktop,
    assistantDocked: docked,
    collapsed: state.collapsed,
    effectiveCollapsed: collapsed,
    immersive: hideChrome,
    toggleCollapsed: state.toggleCollapsed,
    setTempAutoCollapsed: state.setTempAutoCollapsed,
  });

  return (
    <WorkspaceShellContext.Provider value={shellValue}>
      <div className="relative isolate min-h-svh overflow-x-clip workspace-shell">
        <PremiumAtmosphere paused={immersive} />

        <div className={'relative z-10 flex min-h-svh w-full' + (docked ? ' md:pr-[400px]' : '')}>
          {!minimalChrome && <AppSidebar
            data={sidebar}
            collapsed={collapsed}
            immersive={hideChrome}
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
          />}

          <div className="app-frame flex min-h-svh min-w-0 flex-1 flex-col">
            {/* Mobile clean 48px header (< 768px only) */}
            {!hideChrome &&
              (mobileHeader ? (
                <div className="mobile-workspace-header px-4 sm:px-6 md:hidden">{mobileHeader}</div>
              ) : (
                <MobileWorkspaceHeader
                  data={sidebar}
                  immersive={hideChrome}
                  onOpenDrawer={() => setMobileDrawerOpen(true)}
                />
              ))}

            {/* Single unified desktop top bar (>= 768px only, fixed 52px) */}
            {!minimalChrome && <WorkspaceTopHeader />}

            <div className="flex min-h-0 flex-1">
              {!minimalChrome && <WorkspaceLeftPanelSlot />}
              <div
                className={
                  minimalChrome
                    ? 'mx-auto flex min-w-0 w-full max-w-5xl flex-1 flex-col px-4 sm:px-6 md:px-8'
                    : 'mx-auto flex min-w-0 w-full max-w-5xl flex-1 flex-col px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom,0px))] sm:px-6 md:px-8 md:pb-12'
                }
              >
                {notices}
                {children}
              </div>
            </div>
          </div>
        </div>

        <MobileSidebarDrawer
          open={mobileDrawerOpen}
          onClose={() => setMobileDrawerOpen(false)}
          data={sidebar}
          sectionsOpen={state.sectionsOpen}
          onToggleSection={state.toggleSection}
          expanded={state.expanded}
          onToggleExpanded={state.toggleExpandedList}
        />

        {outside}
      </div>
    </WorkspaceShellContext.Provider>
  );
}
