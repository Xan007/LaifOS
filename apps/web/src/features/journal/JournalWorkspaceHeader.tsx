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
          className="grid !size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)]"
        >
          <Plus size={18} />
        </IconButton>
      )}
    </header>
  );
}
