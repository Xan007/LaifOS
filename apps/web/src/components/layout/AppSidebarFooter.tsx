import { Palette, Settings } from 'lucide-react';
import { IconButton } from '../ui/Controls';
import { prepareView } from '../../features/shell/viewModules';
import type { AppSidebarData } from './AppSidebarTypes';
import { SidebarRow } from './SidebarRow';

export function AppSidebarFooter({
  data,
  onNavigate,
}: {
  data: AppSidebarData;
  onNavigate: () => void;
}) {
  const { syncIndicator, simpleView, themeOpen, view } = data;
  const settingsActive = view === 'settings' && !simpleView;
  const isSyncing = syncIndicator?.state === 'syncing';
  const hasSyncError = syncIndicator?.state === 'error';

  const settingsTooltip =
    isSyncing
      ? 'Ajustes — Sincronizando bóveda'
      : hasSyncError
        ? `Ajustes — ${syncIndicator?.label || 'Error de sincronización'}`
        : syncIndicator?.state === 'idle'
          ? 'Ajustes — Sincronizado'
          : 'Ajustes';

  return (
    <div className="shrink-0 border-t border-[var(--line)] px-2.5 py-2.5">
      {data.devFooter && (
        <div className="mb-2 flex items-center justify-between gap-2 px-1">{data.devFooter}</div>
      )}
      <div className="flex items-center justify-between gap-2">
        <SidebarRow
          rowId="settings"
          title={settingsTooltip}
          active={settingsActive}
          onPointerEnter={() => prepareView('settings')}
          onFocus={() => prepareView('settings')}
          onClick={() => {
            onNavigate();
            data.onOpenSettings();
          }}
          className="min-w-0 flex-1 px-2.5 text-[13px]"
          icon={
            <span className="relative inline-flex shrink-0 items-center justify-center">
              <Settings size={15} className="hover-gear" />
              {(isSyncing || hasSyncError) && (
                <span
                  aria-label={syncIndicator?.label}
                  className={`absolute -top-0.5 -right-0.5 size-1.5 rounded-full ${
                    hasSyncError ? 'bg-[var(--danger)]' : 'animate-pulse bg-[var(--accent)]'
                  }`}
                />
              )}
            </span>
          }
        >
          <span className="truncate">Ajustes</span>
        </SidebarRow>

        <IconButton
          type="button"
          onClick={() => {
            onNavigate();
            data.onToggleTheme();
          }}
          title="Apariencia"
          aria-label="Apariencia"
          aria-expanded={themeOpen}
          className={`grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg active:scale-[0.96] ${
            themeOpen
              ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
              : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
          }`}
        >
          <Palette size={15} className="hover-palette" />
        </IconButton>
      </div>
    </div>
  );
}
