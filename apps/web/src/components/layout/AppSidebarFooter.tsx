import { Cloud, CloudAlert, CloudOff, Loader2, Minimize2, Palette, Settings, Shapes } from 'lucide-react';
import { IconButton } from '../ui/Controls';
import { prepareView } from '../../features/shell/viewModules';
import type { AppSidebarData } from './AppSidebarTypes';

export function AppSidebarFooter({
  data,
  onNavigate,
}: {
  data: AppSidebarData;
  onNavigate: () => void;
}) {
  const { syncIndicator, showPetsButton, simpleView, themeOpen, view } = data;
  const settingsActive = view === 'settings' && !simpleView;

  const syncIcon =
    syncIndicator?.state === 'syncing' ? (
      <Loader2 size={15} className="animate-spin text-[var(--accent)]" />
    ) : syncIndicator?.state === 'error' ? (
      <CloudAlert size={15} className="text-[var(--danger)]" />
    ) : syncIndicator?.state === 'offline' ? (
      <CloudOff size={15} />
    ) : (
      <Cloud size={15} />
    );

  return (
    <div className="shrink-0 border-t border-[var(--line)] px-2.5 py-2">
      {data.devFooter && <div className="mb-2 flex items-center justify-between gap-2 px-1">{data.devFooter}</div>}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-0.5">
          {syncIndicator && (
            <IconButton
              type="button"
              onClick={() => {
                onNavigate();
                syncIndicator.onClick?.();
              }}
              title={syncIndicator.label}
              aria-label={syncIndicator.label}
              className="grid size-8 cursor-pointer place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
            >
              {syncIcon}
            </IconButton>
          )}
          {showPetsButton && data.onOpenPets && (
            <IconButton
              type="button"
              onClick={() => {
                onNavigate();
                data.onOpenPets?.();
              }}
              title="Mascotas de escritorio"
              aria-label="Mascotas de escritorio"
              className="grid size-8 cursor-pointer place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]"
            >
              <Shapes size={15} />
            </IconButton>
          )}
          <IconButton
            type="button"
            onClick={() => {
              onNavigate();
              data.onToggleSimpleView();
            }}
            title={simpleView ? 'Vista completa' : 'Despejar vista'}
            aria-label={simpleView ? 'Vista completa' : 'Despejar vista'}
            aria-pressed={simpleView}
            className={`grid size-8 cursor-pointer place-items-center rounded-lg ${
              simpleView
                ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
                : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
            }`}
          >
            <Minimize2 size={15} className="hover-contract" />
          </IconButton>
          <IconButton
            type="button"
            onClick={() => {
              onNavigate();
              data.onToggleTheme();
            }}
            title="Tema y apariencia"
            aria-label="Tema y apariencia"
            aria-expanded={themeOpen}
            className={`grid size-8 cursor-pointer place-items-center rounded-lg ${
              themeOpen
                ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
                : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
            }`}
          >
            <Palette size={15} className="hover-palette" />
          </IconButton>
        </div>

        <button
          type="button"
          onPointerEnter={() => prepareView('settings')}
          onFocus={() => prepareView('settings')}
          onClick={() => {
            onNavigate();
            data.onOpenSettings();
          }}
          aria-current={settingsActive ? 'page' : undefined}
          data-active={settingsActive}
          className="sidebar-row !w-auto shrink-0 px-2.5 text-[13px]"
        >
          <Settings size={15} className="hover-gear shrink-0" />
          <span>Ajustes</span>
        </button>
      </div>
    </div>
  );
}
