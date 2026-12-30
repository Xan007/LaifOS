import { Leaf, Plus } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { SegmentedSubTabs } from '../../components/ui/SegmentedSubTabs';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';

export type HabitTab = 'garden' | 'tree' | 'training';

export function habitTabs(hasTree: boolean, training: boolean) {
  const tabs: { id: HabitTab; label: string }[] = [
    { id: 'garden', label: hasTree ? 'Jardín' : 'Árboles' },
  ];
  if (hasTree) tabs.push({ id: 'tree', label: 'Árbol' });
  if (training) tabs.push({ id: 'training', label: 'Entreno' });
  return tabs;
}

export function HabitsSubTabs({ items, active, onChange }: {
  items: ReturnType<typeof habitTabs>;
  active: HabitTab;
  onChange: (next: HabitTab) => void;
}) {
  return (
    <header className="mb-3 flex items-center md:hidden" data-no-swipe="true">
      <SegmentedSubTabs items={items} active={active} onChange={onChange}
        layoutId="habits-subtab-pill" ariaLabel="Sección de Hábitos" />
    </header>
  );
}

export function HabitsEmptyState({
  pausedCount,
  onPlantNew,
  onOpenMobileList,
}: {
  pausedCount: number;
  onPlantNew: () => void;
  onOpenMobileList?: () => void;
}) {
  const { isDesktop } = useWorkspaceShell();
  return (
    <section className="space-y-4 py-14 text-center">
      <Leaf className="mx-auto text-[var(--accent)]" size={32} />
      <p className="text-sm text-[var(--ink-soft)]">
        {pausedCount ? 'Tus árboles están en pausa.' : 'Planta tu primer árbol para registrar un hábito.'}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button type="button" variant="primary" onClick={onPlantNew} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm">
          <Plus size={15} /> Plantar árbol
        </Button>
        {!isDesktop && pausedCount > 0 && onOpenMobileList && (
          <Button type="button" variant="quiet" onClick={onOpenMobileList} className="min-h-10 rounded-full bg-[var(--bg-inset)] px-4 text-sm">
            Ver pausados ({pausedCount})
          </Button>
        )}
      </div>
    </section>
  );
}
