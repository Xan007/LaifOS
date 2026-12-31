import { Plus } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import {
  useWorkspaceHeader,
  type BreadcrumbItem,
} from '../../components/layout/WorkspaceHeaderContext';
import type { Plan } from './model';
import type { PlansTabId } from './PlansHeader';

function planDotColor(p: Plan): string {
  return p.followTheme ? 'var(--accent)' : `oklch(0.68 0.14 ${p.hue})`;
}

export function usePlansDesktopHeader({
  focused,
  activeTab,
  detailOpen,
  list,
  plan,
  editing,
  onSelectPlan,
  onBackToGrid,
  onSelectTab,
  onNewPlan,
  canCleanDone,
  onCleanDone,
}: {
  focused: boolean;
  activeTab: PlansTabId;
  detailOpen: boolean;
  list: readonly Plan[];
  plan: Plan;
  editing: Plan | undefined;
  onSelectPlan: (id: string) => void;
  onBackToGrid: () => void;
  onSelectTab: (next: PlansTabId) => void;
  onNewPlan: () => void;
  canCleanDone: boolean;
  onCleanDone: () => void;
}) {
  const breadcrumbs: BreadcrumbItem[] =
    activeTab === 'pending'
      ? [{ id: 'plans-root', label: 'Planes', onClick: () => onSelectTab('plans') }, { id: 'pending', label: 'Pendientes' }]
      : [
          {
            id: 'plans-root',
            label: 'Planes',
            onClick: detailOpen ? onBackToGrid : undefined,
          },
          ...(detailOpen && list.length > 0
            ? [
                {
                  id: plan.id,
                  label: plan.title,
                  switcher: {
                    ariaLabel: 'Cambiar plan',
                    items: list.map((p) => ({
                      id: p.id,
                      label: p.title,
                      active: p.id === plan.id,
                      dotColor: planDotColor(p),
                      onSelect: () => onSelectPlan(p.id),
                    })),
                  },
                },
              ]
            : []),
        ];

  const actions =
    activeTab === 'pending' ? (
      canCleanDone ? (
        <Button type="button" variant="quiet" onClick={onCleanDone} className="h-8 px-3 text-xs text-[var(--ink-soft)]">
          Limpiar hechos
        </Button>
      ) : null
    ) : (
      <>
        {!editing && (
          <Button
            type="button"
            variant="primary"
            onClick={onNewPlan}
            className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium"
          >
            <Plus size={14} /> Nuevo plan
          </Button>
        )}
      </>
    );

  useWorkspaceHeader(!focused && activeTab !== 'shopping' ? { breadcrumbs, actions } : null);
}
