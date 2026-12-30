import { Pencil, Pin, Plus } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { Sheet } from '../../components/ui/Sheet';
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
    <Sheet closeLabel="Cerrar mis árboles" open={open} onClose={onClose} label="Mis árboles" size="md">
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
    </Sheet>
  );
}
