import { motion } from 'motion/react';
import { Leaf, Plus } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { SPRING_TACTILE } from '../../lib/motion';

export function HabitsSubTabs({
  active,
  onChange,
}: {
  active: 'trees' | 'training';
  onChange: (next: 'trees' | 'training') => void;
}) {
  return (
    <header className="workspace-header mb-4 md:hidden">
      <div className="workspace-tabs" role="tablist" aria-label="Sección de Hábitos">
        {([
          { id: 'trees', label: 'Árboles' },
          { id: 'training', label: 'Entreno' },
        ] as const).map((item) => {
          const isCurrent = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isCurrent}
              aria-pressed={isCurrent}
              onClick={() => onChange(item.id)}
              className={`relative min-h-10 cursor-pointer px-1 text-sm font-medium transition-colors ${
                isCurrent ? 'text-[var(--ink)]' : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
              }`}
            >
              {item.label}
              {isCurrent && (
                <motion.span
                  layoutId="habits-subtab-indicator"
                  transition={SPRING_TACTILE}
                  className="workspace-underline"
                />
              )}
            </button>
          );
        })}
      </div>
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
