import { Plus } from 'lucide-react';
import { IconButton } from '../../components/ui/Controls';
import { SegmentedSubTabs } from '../../components/ui/SegmentedSubTabs';

const JOURNAL_TABS = [
  { id: 'entries', label: 'Entradas' },
  { id: 'thoughts', label: 'Escritos' },
  { id: 'map', label: 'Mapa' },
] as const;

export function JournalWorkspaceHeader({
  subView,
  setSubView,
  thoughtDetailOpen,
  onNewThought,
  onNewEntry,
}: {
  subView: 'entries' | 'thoughts' | 'map';
  setSubView: (next: 'entries' | 'thoughts' | 'map') => void;
  thoughtDetailOpen: boolean;
  onNewThought: () => void;
  onNewEntry: () => void;
}) {
  const showAdd = !(subView === 'thoughts' && thoughtDetailOpen) && subView !== 'map';
  const addLabel = subView === 'thoughts' ? 'Nuevo escrito' : 'Nueva entrada';

  return (
    <header className="mb-4 flex items-center gap-2 md:hidden">
      <SegmentedSubTabs
        items={JOURNAL_TABS}
        active={subView}
        onChange={setSubView}
        layoutId="journal-subview-pill"
        ariaLabel="Sección de Diario"
      />
      {showAdd && (
        <IconButton
          type="button"
          aria-label={addLabel}
          title={addLabel}
          onClick={() => {
            if (subView === 'thoughts') {
              onNewThought();
            } else {
              onNewEntry();
              setSubView('entries');
            }
          }}
          className="!flex !size-[52px] !p-0 whitespace-nowrap shrink-0 cursor-pointer flex-col items-center justify-center !rounded-2xl bg-[var(--accent)] text-[var(--accent-ink)]"
        >
          <Plus size={16} />
          <span className="text-[11px] font-medium">{subView === 'entries' ? 'Nueva' : 'Nuevo'}</span>
        </IconButton>
      )}
    </header>
  );
}
