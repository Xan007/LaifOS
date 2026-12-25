import { motion } from 'motion/react';
import { Plus } from 'lucide-react';
import { springs, hover } from '../../lib/motion';
import { Button, Chip, IconButton } from '../../components/ui/Controls';

export type PlansTabId = 'plans' | 'pending' | 'shopping';

const TABS: readonly { id: PlansTabId; label: string }[] = [
  { id: 'plans', label: 'Planes' },
  { id: 'pending', label: 'Pendientes' },
  { id: 'shopping', label: 'Compras' },
];

export function PlansHeader({
  activeTab,
  onTabChange,
  editing,
  onNewPlan,
  canCleanDone,
  onCleanDone,
}: {
  activeTab: PlansTabId;
  onTabChange: (next: PlansTabId) => void;
  editing: boolean;
  onNewPlan: () => void;
  canCleanDone: boolean;
  onCleanDone: () => void;
}) {
  return (
    <header className="workspace-header md:hidden">
      <div className="workspace-tabs" role="tablist" aria-label="Sección de Planes">
        {TABS.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <Chip
              key={tab.id}
              role="tab"
              aria-selected={active}
              whileHover={{ opacity: 1 }}
              disabled={editing}
              aria-pressed={active}
              onClick={() => onTabChange(tab.id)}
            >
              {tab.label}
              {active && (
                <motion.span
                  className="workspace-underline"
                  layoutId="pl-underline"
                  transition={springs.snappy}
                />
              )}
            </Chip>
          );
        })}
      </div>
      {activeTab === 'plans' ? (
        <IconButton
          whileHover={hover.action}
          className="pl-new workspace-action"
          disabled={editing}
          aria-label="Nuevo plan"
          onClick={onNewPlan}
        >
          <Plus size={15} /> <span className="new-plan-label">Nuevo plan</span>
        </IconButton>
      ) : (
        activeTab === 'pending' &&
        canCleanDone && (
          <Button className="text-[var(--ink-soft)]" onClick={onCleanDone}>
            Limpiar hechos
          </Button>
        )
      )}
    </header>
  );
}
