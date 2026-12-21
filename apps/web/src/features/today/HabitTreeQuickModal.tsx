import { Leaf, Plus, Undo2, X } from 'lucide-react';
import { Button, IconButton } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import { Canopy } from '../habits/Canopy';
import { dayKey, type Habit, type RecordAction } from '../habits/habits';
import { color, leafFor, leaves } from '../habits/leaves';

export interface QuickLeafAdded {
  date: string;
  kind: 'full' | 'minimal';
  /** Delay before the leaf sprouts (used when opening the modal directly from Hoy). */
  delay?: number;
}

interface HabitTreeQuickModalProps {
  open: boolean;
  habit: Habit | null;
  addedLeaf: QuickLeafAdded | null;
  onClose: () => void;
  onLog: (action: RecordAction) => void;
  onGoToTree: (habitId: string) => void;
}

export function HabitTreeQuickModal({
  open,
  habit,
  addedLeaf,
  onClose,
  onLog,
  onGoToTree,
}: HabitTreeQuickModalProps) {
  const today = dayKey();
  const todayLeaf = habit ? leafFor(habit.log[today] ?? []) : undefined;
  const totalLeaves = habit ? leaves(habit).length : 0;

  const statusLine = addedLeaf
    ? addedLeaf.kind === 'full'
      ? 'Hoja completa añadida hoy'
      : 'Hoja mínima añadida hoy'
    : todayLeaf
      ? todayLeaf === 'full'
        ? 'Hoy sumaste una hoja completa'
        : 'Hoy sumaste una hoja mínima'
      : totalLeaves === 1
        ? '1 hoja en tu árbol'
        : `${totalLeaves} hojas en tu árbol`;

  return (
    <Modal
      open={open && !!habit}
      onClose={onClose}
      size="sm"
      compact
      label={habit ? `Árbol de ${habit.label}` : 'Árbol del hábito'}
    >
      {habit && (
        <div className="flex flex-col">
          <div className="flex items-start justify-between gap-3">
            <h2 className="min-w-0 text-base font-semibold leading-snug tracking-tight text-[var(--ink)] wrap-anywhere">
              {habit.label}
            </h2>
            <IconButton
              type="button"
              onClick={onClose}
              aria-label="Cerrar árbol"
              variant="compact"
              className="shrink-0"
            >
              <X className="size-4" />
            </IconButton>
          </div>

          <div className="mt-2 py-1">
            <Canopy
              habit={habit}
              showRoots={false}
              showCaption={false}
              highlightDate={addedLeaf?.date}
              highlightDelay={addedLeaf?.delay ?? 0}
            />
          </div>

          <p className="mt-1 text-center text-sm text-[var(--ink-soft)]" role="status" aria-live="polite">
            {statusLine}
          </p>

          <div className="mt-5 flex flex-col gap-2.5">
            {!todayLeaf ? (
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  onClick={() => onLog('pos')}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-3 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--line)]"
                >
                  <Plus className="size-3.5" style={{ color: color(habit, 'full') }} />
                  Hoja completa
                </Button>
                <Button
                  type="button"
                  onClick={() => onLog('minimal')}
                  className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full bg-[var(--bg-inset)] px-3 text-xs font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--line)]"
                >
                  <Leaf
                    className="size-3.5"
                    color={color(habit, 'minimal')}
                    fill={color(habit, 'minimal')}
                  />
                  Hoja mínima
                </Button>
              </div>
            ) : (
              <Button
                type="button"
                onClick={() => onLog('undo')}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-full px-3 text-xs font-medium text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
              >
                <Undo2 className="size-3.5" />
                Deshacer hoja de hoy
              </Button>
            )}

            <Button
              type="button"
              variant="primary"
              onClick={() => {
                onClose();
                onGoToTree(habit.id);
              }}
              className="inline-flex min-h-11 w-full items-center justify-center rounded-full bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-92"
            >
              Ir al árbol
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
