import { MessageCircle, Minimize2, Palette, Settings } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { prepareView } from './viewModules';
import type { ViewId } from './navigation';
import type { Dispatch, SetStateAction } from 'react';

type Toggle = Dispatch<SetStateAction<boolean>>;
type Props = {
  setSimpleView: Toggle;
  simpleView: boolean;
  setView: (next: ViewId) => void;
  view: ViewId;
  quick: boolean;
  setQuick: Toggle;
  openSettings: () => void;
  setThemeOpen: Toggle;
  themeOpen: boolean;
};

/** Compact mobile-only top bar (< 768px). Desktop navigation lives in AppSidebar + WorkspaceTopHeader. */
export function VaultHeader({
  setSimpleView,
  simpleView,
  setView,
  view,
  quick,
  setQuick,
  openSettings,
  setThemeOpen,
  themeOpen,
}: Props) {
  return (
    <header className="flex h-12 items-center justify-between gap-4 border-b border-[var(--line)] sm:h-14">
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
      <div className="flex items-center gap-1.5">
        <IconButton
          type="button"
          aria-label="Asistente rápido"
          title="Asistente rápido (Ctrl+K)"
          onPointerEnter={() => prepareView('chat')}
          onFocus={() => prepareView('chat')}
          aria-expanded={quick}
          className="grid size-9 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)]"
          onClick={() => setQuick((v) => !v)}
        >
          <MessageCircle size={17} />
        </IconButton>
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
