import type { ReactNode } from 'react';
import { Skeleton } from '../../components/ui/Skeleton';
import { timing } from '../../lib/motion';
import { DesktopNav } from './DesktopNav';
import { MobileNav } from './MobileNav';

export function AppFrame({ children, moving = false, outside }: {
  children: ReactNode;
  moving?: boolean;
  outside?: ReactNode;
}) {
  return (
    <div className="relative min-h-svh overflow-x-clip">
      <div className="aura-layer" aria-hidden="true" data-moving={moving}
        style={{ animationDuration: `${timing.drift.duration}s` }} />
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
    <AppFrame outside={<div inert><MobileNav view="today" setView={ignore} /></div>}>
      <header inert className="flex h-12 items-center gap-6 border-b border-[var(--line)] sm:h-14">
        <span className="text-[15px] font-semibold tracking-[-0.02em]">LaifOS</span>
        <DesktopNav view="today" navigate={ignore} />
      </header>
      <main className="relative flex flex-1 flex-col pt-6 md:pt-8">
        <Skeleton kind={sealed ? 'sealed' : 'today'} />
      </main>
    </AppFrame>
  );
}
