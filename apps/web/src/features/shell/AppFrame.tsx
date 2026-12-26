import type { ReactNode } from 'react';
import { PremiumAtmosphere } from '../../components/layout/PremiumAtmosphere';
import { Skeleton } from '../../components/ui/Skeleton';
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
        <aside
          inert
          aria-hidden="true"
          className="sticky top-0 hidden h-svh w-[244px] shrink-0 self-start border-r border-[var(--line)] bg-[var(--bg-sidebar)] md:flex md:flex-col"
        >
          <div className="flex h-12 items-center px-4">
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)]">LaifOS</span>
          </div>
          <div className="space-y-2.5 px-3 pt-2">
            <div className="skeleton-bar h-8 rounded-lg" />
            <div className="skeleton-bar h-9 rounded-lg" />
            <div className="space-y-1.5 pt-3">
              <div className="skeleton-bar h-3 w-12 rounded-full" />
              <div className="skeleton-bar h-7 rounded-lg" />
              <div className="skeleton-bar h-7 rounded-lg" />
            </div>
          </div>
        </aside>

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
