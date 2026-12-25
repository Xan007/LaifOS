import { Pencil, Pin, Plus, X } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import {
  useWorkspaceHeader,
  type BreadcrumbItem,
} from '../../components/layout/WorkspaceHeaderContext';
import type { Habit } from './habits';
import { color } from './leaves';
import { HabitsSidebarPanel } from './HabitsSidebarPanel';

export function useHabitsTreeHeader({
  enabled,
  active,
  paused,
  tree,
  onSelect,
  onEdit,
  onTogglePin,
  onNew,
}: {
  enabled: boolean;
  active: readonly Habit[];
  paused: readonly Habit[];
  tree?: Habit;
  onSelect: (id: string) => void;
  onEdit: (habit: Habit) => void;
  onTogglePin: (habit: Habit) => void;
  onNew: () => void;
}) {
  const breadcrumbs: BreadcrumbItem[] = [
    { id: 'habits', label: 'Hábitos' },
    { id: 'trees', label: 'Árboles' },
    ...(tree
      ? [
          {
            id: tree.id,
            label: tree.label,
            switcher: {
              ariaLabel: 'Cambiar árbol',
              items: [
                ...active.map((h) => ({
                  id: h.id,
                  label: h.label,
                  active: h.id === tree.id,
                  dotColor: color(h, 'full'),
                  onSelect: () => onSelect(h.id),
                })),
                ...paused.map((h) => ({
                  id: `paused-${h.id}`,
                  label: `${h.label} (pausado)`,
                  onSelect: () => onEdit(h),
                })),
              ],
            },
          },
        ]
      : []),
  ];

  useWorkspaceHeader(
    enabled
      ? {
          breadcrumbs,
          actions: (
            <>
              {tree && (
                <>
                  <IconButton
                    type="button"
                    aria-pressed={tree.pinnedInHoy}
                    aria-label={tree.pinnedInHoy ? 'Quitar de Hoy' : 'Mostrar en Hoy'}
                    title={tree.pinnedInHoy ? 'Quitar de Hoy' : 'Mostrar en Hoy'}
                    onClick={() => onTogglePin(tree)}
                    className="grid size-8 cursor-pointer place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                  >
                    <Pin size={15} className={tree.pinnedInHoy ? 'fill-current text-[var(--accent)]' : ''} />
                  </IconButton>
                  <IconButton
                    type="button"
                    aria-label="Editar árbol"
                    title="Editar árbol"
                    onClick={() => onEdit(tree)}
                    className="grid size-8 cursor-pointer place-items-center rounded-lg text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
                  >
                    <Pencil size={14} />
                  </IconButton>
                </>
              )}
              <Button
                type="button"
                variant="primary"
                onClick={onNew}
                className="inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium"
              >
                <Plus size={14} /> Plantar árbol
              </Button>
            </>
          ),
        }
      : null,
  );
}

export function HabitsMobileSheet({
  open,
  onClose,
  active,
  paused,
  selectedId,
  onSelect,
  onNew,
  onEdit,
  onTogglePause,
}: {
  open: boolean;
  onClose: () => void;
  active: Habit[];
  paused: Habit[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onNew: () => void;
  onEdit: (habit: Habit) => void;
  onTogglePause: (habit: Habit) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} label="Mis árboles" size="md" flexLayout>
      <div className="shrink-0 px-4 pt-3 pb-2" data-sheet-grip>
        <div className="mb-2.5 flex justify-center">
          <span className="h-1 w-10 rounded-full bg-[var(--line)]" aria-hidden="true" />
        </div>
        <div className="flex min-h-10 items-center justify-between gap-2">
          <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">Mis árboles</h2>
          <IconButton type="button" variant="close" aria-label="Cerrar mis árboles" onClick={onClose}>
            <X size={16} />
          </IconButton>
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-[calc(1rem+env(safe-area-inset-bottom,0px))]">
        <HabitsSidebarPanel
          active={active}
          paused={paused}
          selectedId={selectedId}
          onSelect={onSelect}
          onNew={onNew}
          onEdit={onEdit}
          onTogglePause={onTogglePause}
          closeMobile={onClose}
        />
      </div>
    </Modal>
  );
}
