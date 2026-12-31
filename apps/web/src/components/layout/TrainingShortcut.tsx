import { Dumbbell, ListChecks, NotebookPen } from 'lucide-react';
import { prepareView } from '../../features/shell/viewModules';
import type { AppSidebarData } from './AppSidebarTypes';
import { SidebarBranchRow, SidebarStaggerItem } from './AppSidebarTreeList';
import { SidebarRow } from './SidebarRow';

const TRAINING_SUBS = [
  { id: 'routines', label: 'Rutinas', icon: ListChecks },
  { id: 'exercises', label: 'Ejercicios', icon: Dumbbell },
  { id: 'notes', label: 'Apuntes', icon: NotebookPen },
] as const;

export function TrainingShortcut({ data, expanded, toggle, onNavigate }: {
  data: AppSidebarData;
  expanded: boolean;
  toggle: () => void;
  onNavigate: () => void;
}) {
  const selected = !data.simpleView && data.view === 'habits' && data.habitsSubView === 'training';
  return (
    <SidebarBranchRow
      rowId="habits:training"
      label="Entreno"
      icon={<Dumbbell size={15} className="shrink-0" />}
      active={selected && !expanded}
      expanded={expanded}
      hasChildren
      expandLabel="Mostrar subsecciones de entreno"
      collapseLabel="Ocultar subsecciones de entreno"
      onPrepare={() => prepareView('habits')}
      onSelect={() => { onNavigate(); data.onSelectTraining('routines'); }}
      onToggleExpand={toggle}
    >
      <div className="space-y-0.5 pt-0.5">
        {TRAINING_SUBS.map((sub, index) => {
          const Icon = sub.icon;
          const active = selected && data.trainingSection === sub.id;
          return (
            <SidebarStaggerItem key={sub.id} index={index}>
              <SidebarRow
                rowId={`training:${sub.id}`}
                active={active}
                onClick={() => { onNavigate(); data.onSelectTraining(sub.id); }}
                icon={<Icon size={13} className="shrink-0 opacity-75" />}
                className="sidebar-row--sub"
              >
                <span className="min-w-0 flex-1 truncate">{sub.label}</span>
              </SidebarRow>
            </SidebarStaggerItem>
          );
        })}
      </div>
    </SidebarBranchRow>
  );
}
