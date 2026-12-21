import { QuickAssistantDrawer } from '../chat/QuickAssistantDrawer';
import { Minimize2, Palette, Settings } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { DesktopNav } from './DesktopNav';
import { prepareView } from './viewModules';
import type { ViewId } from './navigation';
import type { Dispatch, SetStateAction, ComponentProps } from 'react';

type Toggle = Dispatch<SetStateAction<boolean>>;
type Props = {
  setSimpleView: Toggle;
  simpleView: boolean;
  setView: (next: ViewId) => void;
  view: ViewId;
  navigate: (next: ViewId) => void;
  quick: boolean;
  setQuick: Toggle;
  chatState: ComponentProps<typeof QuickAssistantDrawer>['chat'];
  openSettings: () => void;
  setSelectedJournalId: (id: string) => void;
  setThemeOpen: Toggle;
  themeOpen: boolean;
};

export function VaultHeader({
  setSimpleView,
  simpleView,
  setView,
  view,
  navigate,
  quick,
  setQuick,
  chatState,
  openSettings,
  setSelectedJournalId,
  setThemeOpen,
  themeOpen,
}: Props) {
  return (
    <header className="flex h-12 items-center justify-between gap-4 border-b border-[var(--line)] sm:h-14">
      <div className="flex items-center gap-6">
        <Button
          type="button"
          onClick={() => {
            setSimpleView(false);
            setView('today');
          }}
          className="cursor-pointer rounded-md text-[15px] font-semibold tracking-[-0.02em] text-[var(--ink)] outline-none focus-visible:underline focus-visible:underline-offset-4"
        >
          LaifOS
        </Button>
        {!simpleView && <DesktopNav view={view} navigate={navigate} />}
      </div>
      <div className="flex items-center gap-2">
        <QuickAssistantDrawer
          onExpand={() => {
            setSimpleView(false);
            navigate('chat');
          }}
          open={quick}
          setOpen={setQuick}
          chat={chatState}
          onOpenSettings={openSettings}
          onOpenJournalEntry={(id) => {
            setSelectedJournalId(id);
            setSimpleView(false);
            navigate('journal');
          }}
        />
        <IconButton
          type="button"
          onClick={() => setSimpleView((v) => !v)}
          title={simpleView ? 'Vista completa' : 'Despejar vista'}
          aria-label={simpleView ? 'Vista completa' : 'Despejar vista'}
          aria-pressed={simpleView}
          className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors ${
            simpleView
              ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
              : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
          }`}
        >
          <Minimize2 className="hover-contract h-4 w-4" />
        </IconButton>
        <IconButton
          type="button"
          onClick={() => setThemeOpen((o) => !o)}
          title="Paleta y tema"
          aria-label="Paleta OKLCH y tema"
          aria-expanded={themeOpen}
          className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors ${
            themeOpen
              ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
              : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
          }`}
        >
          <Palette className="hover-palette h-4 w-4" />
        </IconButton>
        <IconButton
          type="button"
          onPointerEnter={() => prepareView('settings')}
          onFocus={() => prepareView('settings')}
          onClick={openSettings}
          title="Ajustes"
          aria-label="Ajustes"
          aria-current={view === 'settings' && !simpleView ? 'page' : undefined}
          className={`inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full transition-colors ${
            view === 'settings' && !simpleView
              ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
              : 'text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]'
          }`}
        >
          <Settings className="hover-gear h-4 w-4" />
        </IconButton>
      </div>
    </header>
  );
}
