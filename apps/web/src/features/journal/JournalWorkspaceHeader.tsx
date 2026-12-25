import { motion } from 'motion/react';
import { Plus } from 'lucide-react';
import { springs } from '../../lib/motion';
import { Button } from '../../components/ui/Controls';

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
  return (
    <header className="workspace-header md:hidden">
      <div className="workspace-tabs">
        {(
          [
            { id: 'entries', label: 'Entradas' },
            { id: 'thoughts', label: 'Escritos' },
            { id: 'map', label: 'Mapa' },
          ] as const
        ).map((tab) => {
          const active = subView === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              aria-pressed={active}
              onClick={() => setSubView(tab.id)}
              className="transition-colors"
            >
              <span>{tab.label}</span>
              {active && (
                <motion.span
                  layoutId="journal-subview-underline"
                  transition={springs.snappy}
                  className="workspace-underline"
                />
              )}
            </button>
          );
        })}
      </div>

      {!(subView === 'thoughts' && thoughtDetailOpen) && (
        <Button
          type="button"
          variant="primary"
          onClick={() => {
            if (subView === 'thoughts') {
              onNewThought();
            } else {
              onNewEntry();
              setSubView('entries');
            }
          }}
          className="workspace-action shrink-0"
        >
          <Plus size={15} />
          <span>{subView === 'thoughts' ? 'Nuevo escrito' : 'Nueva'}</span>
        </Button>
      )}
    </header>
  );
}
