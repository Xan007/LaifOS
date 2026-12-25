import { Leaf, Plus } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { SegmentedSubTabs } from '../../components/ui/SegmentedSubTabs';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';

const HABITS_TABS = [
  { id: 'trees', label: 'Árboles' },
  { id: 'training', label: 'Entreno' },
] as const;

export function HabitsSubTabs({
  active,
  onChange,
}: {
  active: 'trees' | 'training';
  onChange: (next: 'trees' | 'training') => void;
}) {
  return (
    <header className="mb-4 flex items-center md:hidden">
      <SegmentedSubTabs
        items={HABITS_TABS}
        active={active}
        onChange={onChange}
        layoutId="habits-subtab-pill"
        ariaLabel="Sección de Hábitos"
      />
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
