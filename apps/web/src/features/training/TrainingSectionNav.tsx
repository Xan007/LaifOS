import { Plus, Timer } from 'lucide-react';
import { SegmentedSubTabs } from '../../components/ui/SegmentedSubTabs';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import type { TrainingSidebarSection } from './TrainingSidebar';

const SECTIONS: readonly { id: TrainingSidebarSection; label: string }[] = [
  { id: 'routines', label: 'Rutinas' },
  { id: 'exercises', label: 'Ejercicios' },
  { id: 'notes', label: 'Apuntes' },
];

export function TrainingSectionNav({
  section,
  onSelect,
  onOpenTimerSetup,
  onNewTemplate,
  onNewExercise,
  onNewNote,
}: {
  section: TrainingSidebarSection;
  onSelect: (next: TrainingSidebarSection) => void;
  onOpenTimerSetup: () => void;
  onNewTemplate: () => void;
  onNewExercise: () => void;
  onNewNote: () => void;
}) {
  const { isDesktop } = useWorkspaceShell();
  const create = section === 'routines' ? onNewTemplate : section === 'exercises' ? onNewExercise : onNewNote;
  const label = section === 'routines' ? 'Nueva rutina' : section === 'exercises' ? 'Nuevo ejercicio' : 'Nuevo apunte';

  return (
    <nav aria-label="Secciones de entreno" data-no-swipe="true" className="tr-navigation">
      <div className="flex min-w-0 flex-1 sm:max-w-sm">
        <SegmentedSubTabs items={SECTIONS} active={section} onChange={onSelect}
          ariaLabel="Vistas de entreno" layoutId="training-section" />
      </div>
      {!isDesktop && <div className="flex w-[5.5rem] shrink-0 items-center justify-end">
        {section === 'routines' && <button type="button" className="tr-tool" title="Temporizador"
          aria-label="Temporizador" onClick={onOpenTimerSetup}><Timer size={19} /></button>}
        <button type="button" className="tr-tool" aria-label={label} title={label} onClick={create}>
          <Plus size={21} />
        </button>
      </div>}
    </nav>
  );
}
