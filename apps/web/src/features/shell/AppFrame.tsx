import type { ReactNode } from 'react';
import { Skeleton } from '../../components/ui/Skeleton';
import { timing } from '../../lib/motion';
import { MobileNav } from './MobileNav';

export function AppFrame({ children, moving = false, outside }: {
  children: ReactNode;
  moving?: boolean;
  outside?: ReactNode;
}) {
  return (
    <div className="relative min-h-svh overflow-x-clip">
      <div
        className="aura-layer"
        aria-hidden="true"
        data-moving={moving}
        style={{ animationDuration: `${timing.drift.duration}s` }}
      />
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
    <div className="relative min-h-svh overflow-x-clip">
      <div
        className="aura-layer"
        aria-hidden="true"
        data-moving={false}
        style={{ animationDuration: `${timing.drift.duration}s` }}
      />
      <div className="relative z-10 flex min-h-svh w-full">
        <aside
          inert
          aria-hidden="true"
          className="hidden h-svh w-[244px] shrink-0 border-r border-[var(--line)] bg-[var(--bg-sidebar)] md:flex md:flex-col"
        >
          <div className="flex h-12 items-center px-4">
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)]">LaifOS</span>
          </div>
          <div className="space-y-3 px-3 pt-2">
            <div className="h-8 rounded-lg bg-[var(--bg-inset)] opacity-60" />
            <div className="h-9 rounded-lg bg-[var(--bg-inset)] opacity-75" />
            <div className="space-y-1.5 pt-3">
              <div className="h-3 w-12 rounded bg-[var(--bg-inset)] opacity-50" />
              <div className="h-7 rounded-lg bg-[var(--bg-inset)] opacity-45" />
              <div className="h-7 rounded-lg bg-[var(--bg-inset)] opacity-40" />
            </div>
          </div>
        </aside>

        <div className="flex min-h-svh min-w-0 flex-1 flex-col">
          <header inert className="flex h-12 items-center border-b border-[var(--line)] px-4 sm:px-6 md:px-8">
            <span className="text-[15px] font-semibold tracking-[-0.02em] md:hidden">LaifOS</span>
            <span className="hidden h-4 w-20 rounded bg-[var(--bg-inset)] opacity-60 md:block" />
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
