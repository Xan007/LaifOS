import { TrainingShortcut } from './TrainingShortcut';
import { QuickSyncButton } from '../../features/sync/QuickSyncButton';
import { useOpenAlbum } from '../../features/album/Album';
import { Images, MessageCircle } from 'lucide-react';
import { GraduationCap, Home, PanelLeftClose, Search, X } from 'lucide-react';
import { prepareView } from '../../features/shell/viewModules';
import { IconButton } from '../ui/Controls';
import { AppSidebarFooter } from './AppSidebarFooter';
import { AppSidebarSections } from './AppSidebarSections';
import { SidebarMotionProvider, SidebarRow } from './SidebarRow';
import type { AppSidebarData } from './AppSidebarTypes';
import type {
  SidebarExpandedLists,
  SidebarSectionKey,
  SidebarSectionsOpen,
} from './useAppSidebarState';

export function AppSidebarContent({
  data,
  sectionsOpen,
  onToggleSection,
  expanded,
  onToggleExpanded,
  onCollapse,
  onNavigate,
  mode = 'desktop',
}: {
  data: AppSidebarData;
  sectionsOpen: SidebarSectionsOpen;
  onToggleSection: (key: SidebarSectionKey) => void;
  expanded: SidebarExpandedLists;
  onToggleExpanded: (key: keyof SidebarExpandedLists) => void;
  onCollapse: () => void;
  onNavigate: () => void;
  mode?: 'desktop' | 'peek' | 'mobile';
}) {
  const openAlbum = useOpenAlbum();
  const todayActive = data.simpleView || data.view === 'today';
  const isMobile = mode === 'mobile';

  return (
    <SidebarMotionProvider mode={mode}>
      {/* Zone 1: Fixed 52px Header */}
      <div className="flex h-[52px] shrink-0 items-center justify-between gap-2 px-3">
        <button
          type="button"
          onClick={() => {
            onNavigate();
            data.onSelectToday();
          }}
          className="inline-flex min-w-0 cursor-pointer items-center gap-2 rounded-md px-1 text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)] outline-none focus-visible:underline focus-visible:underline-offset-4 active:scale-[0.985]"
        >
          <span className="whitespace-nowrap">LaifOS</span>
        </button>

        {!isMobile && <div className="mr-auto"><QuickSyncButton desktop/></div>}
        {mode === 'desktop' && (
          <IconButton
            type="button"
            onClick={onCollapse}
            aria-label="Ocultar barra lateral"
            title="Ocultar barra lateral (Ctrl+\)"
            className="grid size-8 shrink-0 cursor-pointer place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)] active:scale-[0.96]"
          >
            <PanelLeftClose size={16} />
          </IconButton>
        )}

        {isMobile && (
          <IconButton
            type="button"
            onClick={onCollapse}
            aria-label="Cerrar menú"
            className="grid size-9 shrink-0 cursor-pointer place-items-center rounded-xl text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)] active:scale-[0.96]"
          >
            <X size={17} />
          </IconButton>
        )}
      </div>

      <nav aria-label="Espacios" className="sidebar-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="space-y-1 px-2.5 pb-0.5">
          <button
            type="button"
            onClick={() => {
              onNavigate();
              data.onOpenSearch();
            }}
            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--ink-soft)] transition-colors hover:text-[var(--ink)] active:scale-[0.985] ${
              isMobile ? 'h-10 text-[13px]' : 'h-8 rounded-lg'
            }`}
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <Search size={isMobile ? 15 : 13} className="shrink-0 text-[var(--ink-faint)]" />
              <span className="truncate">Buscar</span>
            </span>
            {!isMobile && (
              <kbd className="shrink-0 font-sans text-[10px] font-medium text-[var(--ink-faint)]">
                Ctrl+K
              </kbd>
            )}
          </button>

          <SidebarRow
            rowId="today"
            active={todayActive}
            onClick={() => {
              onNavigate();
              data.onSelectToday();
            }}
            icon={<Home size={16} className="shrink-0" />}
            className="sidebar-row--primary"
          >
            <span className="truncate">Hoy</span>
          </SidebarRow>
        </div>
        <AppSidebarSections
          data={data}
          sectionsOpen={sectionsOpen}
          onToggleSection={onToggleSection}
          expanded={expanded}
          onToggleExpanded={onToggleExpanded}
          onNavigate={onNavigate}
        />

        <div className="mx-2.5 mt-2 space-y-0.5 border-t border-[var(--line)] py-2">
          <TrainingShortcut data={data} expanded={expanded.training}
            toggle={() => onToggleExpanded('training')} onNavigate={onNavigate} />
          {openAlbum && (
            <SidebarRow
              rowId="collection"
              active={false}
              icon={<Images size={16} className="shrink-0" />}
              className="sidebar-row--primary"
              onClick={() => {
                onNavigate();
                openAlbum('room');
              }}
            >
              <span className="truncate">Mi colección</span>
            </SidebarRow>
          )}
          {data.onSelectUniversity && (
            <SidebarRow
              rowId="university"
              active={!data.simpleView && data.view === 'university'}
              onPointerEnter={() => prepareView('university')}
              onFocus={() => prepareView('university')}
              onClick={() => {
                onNavigate();
                data.onSelectUniversity?.();
              }}
              icon={<GraduationCap size={16} className="shrink-0" />}
              className="sidebar-row--primary"
            >
              <span className="truncate">Universidad</span>
            </SidebarRow>
          )}
          {data.onOpenAssistant && <SidebarRow rowId="assistant" active={false} icon={<MessageCircle size={16}/>}
            className="sidebar-row--primary" onClick={() => { onNavigate(); data.onOpenAssistant?.(); }}>
            <span className="flex flex-1 items-center justify-between">Asistente
              {!isMobile && <kbd className="font-sans text-[10px] text-[var(--ink-faint)]">Ctrl+J</kbd>}
            </span>
          </SidebarRow>}
        </div>
      </nav>

      {/* Zone 4: Pinned Footer */}
      <AppSidebarFooter data={data} onNavigate={onNavigate} />
    </SidebarMotionProvider>
  );
}
