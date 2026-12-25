import { Pencil, Plus, Settings2 } from 'lucide-react';
import { Button, Chip, IconButton, SegmentedControl } from '../../components/ui/Controls';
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
  list,
  plan,
  large,
  resize,
  editing,
  edit,
  valid,
  update,
  style,
  onSelectPlan,
  onSelectTab,
  onNewPlan,
  canCleanDone,
  onCleanDone,
}: {
  focused: boolean;
  activeTab: PlansTabId;
  list: readonly Plan[];
  plan: Plan;
  large: boolean;
  resize: (next: boolean) => void;
  editing: Plan | undefined;
  edit: (next: Plan | undefined) => void;
  valid: Plan | undefined;
  update: (next: Plan) => void | Promise<boolean>;
  style: (open: boolean) => void;
  onSelectPlan: (id: string) => void;
  onSelectTab: (next: PlansTabId) => void;
  onNewPlan: () => void;
  canCleanDone: boolean;
  onCleanDone: () => void;
}) {
  const breadcrumbs: BreadcrumbItem[] =
    activeTab === 'pending'
      ? [{ id: 'plans-root', label: 'Planes', onClick: () => onSelectTab('plans') }, { id: 'pending', label: 'Pendientes' }]
      : [
          { id: 'plans-root', label: 'Planes' },
          ...(list.length > 0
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
        {list.length > 0 && (
          <>
            {editing ? (
              <Button type="button" variant="quiet" onClick={() => edit(undefined)} className="h-8 px-3 text-xs">
                Cancelar
              </Button>
            ) : (
              <SegmentedControl aria-label="Tamaño de los cuadros" className="pl-switch !h-8 !text-xs">
                <Chip aria-pressed={!large} onClick={() => resize(false)} className="!h-7 !px-2.5 !text-xs">
                  Normal
                </Chip>
                <Chip aria-pressed={large} onClick={() => resize(true)} className="!h-7 !px-2.5 !text-xs">
                  Cuadros grandes
                </Chip>
              </SegmentedControl>
            )}
            <IconButton
              type="button"
              aria-label="Ajustes del post-it"
              title="Estilo del post-it"
              onClick={() => style(true)}
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 text-xs text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
            >
              <Settings2 size={14} />
              <span>Estilo</span>
            </IconButton>
            {editing ? (
              <Button
                type="button"
                variant="primary"
                disabled={!valid?.title}
                onClick={() => { if (valid) update(valid); edit(undefined); }}
                className="inline-flex h-8 items-center rounded-full px-3.5 text-xs font-medium"
              >
                Listo
              </Button>
            ) : (
              <Button
                type="button"
                variant="quiet"
                onClick={() => edit(plan)}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <Pencil size={13} />
                <span>Editar</span>
              </Button>
            )}
          </>
        )}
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
