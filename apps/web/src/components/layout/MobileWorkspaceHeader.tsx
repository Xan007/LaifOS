import { MessageCircle } from 'lucide-react';
import { Loader2, Palette, PanelLeft, Search } from 'lucide-react';
import { IconButton } from '../ui/Controls';
import { triggerHaptic } from '../../lib/sound-haptics';
import { prepareView } from '../../features/shell/viewModules';
import type { AppSidebarData } from './AppSidebarTypes';

function resolveMobileTitle(data: AppSidebarData): string {
  if (data.simpleView) return 'Vuelta suave';
  if (data.view === 'today') return 'Hoy';
  if (data.view === 'journal') return 'Diario';
  if (data.view === 'habits') return 'Hábitos';
  if (data.view === 'plans') return 'Planes';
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
  const showSync =
    data.syncIndicator?.state === 'syncing' || data.syncIndicator?.state === 'error';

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
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl text-[var(--ink-soft)] active:bg-[var(--bg-inset)] active:text-[var(--ink)]"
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

        {showSync &&
          (data.syncIndicator?.state === 'syncing' ? (
            <Loader2
              size={13}
              aria-label={data.syncIndicator.label}
              className="shrink-0 animate-spin text-[var(--accent)]"
            />
          ) : (
            <span
              aria-label={data.syncIndicator?.label}
              className="size-1.5 shrink-0 rounded-full bg-[var(--danger)]"
            />
          ))}
      </div>

      <div className="flex shrink-0 items-center gap-1">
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
          aria-label="Apariencia"
          title="Apariencia"
          aria-expanded={data.themeOpen}
          onClick={() => {
            triggerHaptic('selection');
            data.onToggleTheme();
          }}
          className={`grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl ${
            data.themeOpen
              ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
              : 'text-[var(--ink-soft)] active:bg-[var(--bg-inset)] active:text-[var(--ink)]'
          }`}
        >
          <Palette size={18} />
        </IconButton>
        <IconButton
          type="button"
          aria-label="Buscar"
          title="Buscar"
          onPointerEnter={() => prepareView('chat')}
          onClick={() => {
            triggerHaptic('selection');
            data.onOpenSearch();
          }}
          className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-xl text-[var(--ink-soft)] active:bg-[var(--bg-inset)] active:text-[var(--ink)]"
        >
          <Search size={18} />
        </IconButton>
        {data.onOpenAssistant && <IconButton aria-label="Asistente" onClick={data.onOpenAssistant} className="size-10">
          <MessageCircle size={19}/>
        </IconButton>}
      </div>
    </header>
  );
}
