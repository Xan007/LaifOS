import type { ReactNode } from 'react';
import { PremiumAtmosphere } from '../../components/layout/PremiumAtmosphere';
import { Skeleton } from '../../components/ui/Skeleton';
import { AppSidebar } from '../../components/layout/AppSidebar';
import { readStoredBool, SIDEBAR_COLLAPSED_KEY } from '../../components/layout/useAppSidebarState';
import { MobileNav } from './MobileNav';

export function AppFrame({ children, outside }: {
  children: ReactNode;
  outside?: ReactNode;
}) {
  return (
    <div className="relative isolate min-h-svh overflow-x-clip">
      <PremiumAtmosphere />
      <div className="app-frame relative z-10 mx-auto flex min-h-svh w-full max-w-5xl flex-col px-4 pb-[calc(6rem+env(safe-area-inset-bottom,0px))] sm:px-6 md:px-8 md:pb-12">
        {children}
      </div>
      {outside}
    </div>
  );
}

const ignore = () => undefined;

export function OpeningFrame({ sealed = false }: { sealed?: boolean }) {
  return (
    <div className="relative isolate min-h-svh overflow-x-clip">
      <PremiumAtmosphere paused interactive={false} />
      <div className="relative z-10 flex min-h-svh w-full">
        <div inert aria-hidden="true" className="hidden md:flex">
          <AppSidebar collapsed={readStoredBool(SIDEBAR_COLLAPSED_KEY, false)} immersive={false}
            sectionsOpen={{ journal: false, habits: false, plans: false }}
            expanded={{ trees: true, plans: true, training: true }} peeking={false}
            onToggleSection={ignore} onToggleExpanded={ignore} onCollapse={ignore} onEdgeEnter={ignore}
            onEdgeLeave={ignore} onPeekEnter={ignore} onPeekLeave={ignore} closePeek={ignore}
            data={{
              view: 'today', simpleView: false, journalSubView: 'entries', habitsSubView: 'trees',
              trainingSection: 'routines', plansSubView: 'plans', trees: [], plans: [], themeOpen: false,
              onSelectToday: ignore, onOpenSearch: ignore, onSelectJournal: ignore, onNewJournalEntry: ignore,
              onSelectTrees: ignore, onNewTree: ignore, onSelectTraining: ignore, onSelectPlans: ignore,
              onNewPlan: ignore, onToggleSimpleView: ignore, onToggleTheme: ignore, onOpenSettings: ignore,
            }}/>
        </div>
        <div className="flex min-h-svh min-w-0 flex-1 flex-col">
          <header inert className="flex h-[52px] items-center justify-between border-b border-[var(--line)] px-4 sm:px-6 md:px-8">
            <span className="text-[15px] font-semibold tracking-[-0.02em] md:hidden">LaifOS</span>
            <span className="skeleton-bar hidden h-3.5 w-20 rounded-full md:block" />
            <span className="skeleton-bar hidden h-8 w-24 rounded-full md:block" />
          </header>
          <main className="relative mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 pt-6 sm:px-6 md:px-8 md:pt-7">
            <Skeleton kind={sealed ? 'sealed' : 'today'} />
          </main>
        </div>
      </div>
      <div inert><MobileNav view="today" setView={ignore} /></div>
    </div>
  );
}
