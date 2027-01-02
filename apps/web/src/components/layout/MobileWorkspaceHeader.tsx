import { CollectionButton } from './CollectionButton';
import { QuickSyncButton } from '../../features/sync/QuickSyncButton';
import { MessageCircle } from 'lucide-react';
import { PanelLeft, Search } from 'lucide-react';
import { IconButton } from '../ui/Controls';
import { triggerHaptic } from '../../lib/sound-haptics';
import type { AppSidebarData } from './AppSidebarTypes';

function resolveMobileTitle(data: AppSidebarData): string {
  if (data.simpleView) return 'Vuelta suave';
  if (data.view === 'today') return 'Hoy';
  if (data.view === 'journal') return 'Diario';
  if (data.view === 'habits') return data.habitsSubView === 'training' ? 'Entreno' : 'Hábitos';
  if (data.view === 'plans') return data.plansSubView === 'shopping' ? 'Compras' : 'Planes';
  if (data.view === 'university') return 'Universidad';
  if (data.view === 'settings') return 'Ajustes';
  if (data.view === 'chat') return 'Chat';
  return 'LaifOS';
}

export function MobileWorkspaceHeader({
  data,
  immersive,
  onOpenDrawer,
}: {
  data: AppSidebarData;
  immersive: boolean;
  onOpenDrawer: () => void;
}) {
  if (immersive) return null;

  const title = resolveMobileTitle(data);

  return (
    <header className="mobile-workspace-header sticky top-0 z-20 flex h-[52px] shrink-0 items-center justify-between gap-2 border-b border-[var(--line)]/70 bg-[var(--bg-canvas)] px-3 sm:px-5 md:hidden">
      <div className="flex min-w-0 items-center gap-1.5">
        <IconButton
          type="button"
          aria-label="Abrir menú"
          title="Abrir menú"
          onClick={() => {
            triggerHaptic('light');
            onOpenDrawer();
          }}
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-[var(--ink-soft)] active:bg-[var(--bg-inset)] active:text-[var(--ink)]"
        >
          <PanelLeft size={19} />
        </IconButton>

        <span className="truncate text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
          {data.view === 'today' && !data.simpleView ? (
            <>
              <span className="mobile-current-title">{title}</span>
              <span className="mobile-journal-preview">Diario</span>
            </>
          ) : title}
        </span>
      </div>

      <div className="flex shrink-0 items-center gap-1">
        {!data.simpleView && <><CollectionButton /><QuickSyncButton/></>}
        {data.simpleView && (
          <button
            type="button"
            onClick={data.onToggleSimpleView}
            className="!min-h-9 !min-w-0 cursor-pointer rounded-full bg-[var(--bg-inset)] px-3 text-xs font-medium text-[var(--ink)]"
          >
            Vista completa
          </button>
        )}
        <IconButton
          type="button"
          aria-label="Buscar"
          title="Buscar"
          onClick={() => {
            triggerHaptic('selection');
            data.onOpenSearch();
          }}
          className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-xl text-[var(--ink-soft)] active:bg-[var(--bg-inset)] active:text-[var(--ink)]"
        >
          <Search size={18} />
        </IconButton>
        {data.onOpenAssistant && !data.simpleView && <IconButton aria-label="Asistente" onClick={data.onOpenAssistant} className="grid size-11 place-items-center rounded-xl text-[var(--ink-soft)] active:bg-[var(--bg-inset)]">
          <MessageCircle size={19}/>
        </IconButton>}
      </div>
    </header>
  );
}
