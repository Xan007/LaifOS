import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { IconButton } from '../../components/ui/Controls';
import { SegmentedSubTabs } from '../../components/ui/SegmentedSubTabs';

export type PlansTabId = 'plans' | 'pending' | 'shopping';

const TABS: readonly { id: PlansTabId; label: string }[] = [
  { id: 'plans', label: 'Planes' },
  { id: 'pending', label: 'Pendientes' },
];

export function PlansHeader({
  activeTab,
  onTabChange,
  editing,
  onBack,
  onNewPlan,
  canCleanDone,
  onCleanDone,
}: {
  activeTab: PlansTabId;
  onTabChange: (next: PlansTabId) => void;
  editing: boolean;
  onBack?: () => void;
  onNewPlan: () => void;
  canCleanDone: boolean;
  onCleanDone: () => void;
}) {
  if (activeTab === 'shopping') return null;
  return (
    <header className="mb-4 flex items-center gap-2 md:hidden">
      {activeTab === 'plans' && onBack && (
        <IconButton aria-label="Volver a mis planes" onClick={onBack}>
          <ArrowLeft size={18} />
        </IconButton>
      )}
      <SegmentedSubTabs
        items={TABS}
        active={activeTab}
        onChange={onTabChange}
        layoutId="plans-subtab-pill"
        ariaLabel="Sección de Planes"
        disabled={editing}
      />
      {activeTab === 'plans' && !onBack ? (
        <IconButton
          type="button"
          disabled={editing}
          aria-label="Nuevo plan"
          title="Nuevo plan"
          onClick={onNewPlan}
          className="!flex !size-[52px] max-[380px]:!size-11 !p-0 whitespace-nowrap shrink-0 cursor-pointer flex-col items-center justify-center !rounded-2xl bg-[var(--accent)] text-[var(--accent-ink)]"
        >
          <Plus size={18} />
          <span className="text-[11px] font-medium max-[380px]:hidden">Nuevo</span>
        </IconButton>
      ) : (
        activeTab === 'pending' &&
        canCleanDone && (
          <IconButton
            type="button"
            aria-label="Limpiar hechos"
            title="Limpiar hechos"
            onClick={onCleanDone}
            className="grid !size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-[var(--bg-inset)] text-[var(--ink-soft)]"
          >
            <Trash2 size={16} />
          </IconButton>
        )
      )}
    </header>
  );
}
