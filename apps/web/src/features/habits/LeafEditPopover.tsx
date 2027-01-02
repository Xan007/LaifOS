import { useState } from 'react';
import { Popover } from '@base-ui/react/popover';
import { X } from 'lucide-react';
import { Button } from '../../components/ui/Controls';
import { PastDatePicker } from '../../components/ui/PastDatePicker';
import { SegmentedSubTabs } from '../../components/ui/SegmentedSubTabs';
import { Sheet } from '../../components/ui/Sheet';
import { useWorkspaceShell } from '../../components/layout/WorkspaceHeaderContext';
import { civil, local, shift } from '../schedule/calendar';
import { growthFor, leafFor } from './leaves';
import type { Habit, RecordAction } from './types';

export interface LeafTarget {
  /** Existing leaf dateKey (Date.toDateString()) when editing an existing leaf. */
  date?: string;
  /** Default YYYY-MM-DD civil date when creating a new leaf for a specific past day. */
  defaultCivilDate?: string;
  anchor: Element;
}

export interface LeafEditPopoverProps {
  habit: Habit;
  target: LeafTarget;
  onClose: () => void;
  record: (day: string, action: RecordAction) => void;
}

const formatDate = (day: string) =>
  new Date(day).toLocaleDateString('es', { day: 'numeric', month: 'short', year: 'numeric' });

export function LeafEditPopover({ habit, target, onClose, record }: LeafEditPopoverProps) {
  const { isDesktop } = useWorkspaceShell();
  const original = target.date;
  const today = civil();
  const yesterday = shift(today, -1);
  const initialCivil = original
    ? civil(new Date(original))
    : target.defaultCivilDate && target.defaultCivilDate <= today
      ? target.defaultCivilDate
      : yesterday;

  const [date, setDate] = useState(initialCivil);
  const [leafType, setLeafType] = useState<'full' | 'minimal'>(
    original ? leafFor(habit.log[original]) ?? 'full' : 'full',
  );
  const [note, setNote] = useState(original ? habit.leafNotes?.[original] ?? '' : '');
  const [deleting, confirmDelete] = useState(false);

  const day = local(date).toDateString();
  const conflict = day !== original && Boolean(leafFor(habit.log[day]));
  const isMatured = Boolean(original && growthFor(habit).matureDates.has(original));

  const tree = target.anchor.closest('svg');
  const openLeft = Boolean(
    tree && target.anchor.getBoundingClientRect().left < tree.getBoundingClientRect().left + tree.clientWidth / 2,
  );
  const title = original ? 'Editar hoja' : 'Registrar otro día';

  const content = (
    <div data-no-swipe="true" className="space-y-3 text-sm text-[var(--ink)]">
      {isDesktop && (
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">{title}</h3>
          <button
            type="button"
            aria-label="Cerrar"
            onClick={onClose}
            className="grid size-9 cursor-pointer place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {original && isMatured && (
        <p className="text-xs text-[var(--ink-soft)]">
          Maduró tu hoja mínima del {formatDate(original)}.
        </p>
      )}

      <PastDatePicker
        value={date}
        max={today}
        compact
        ariaLabel="Fecha de la hoja"
        onChange={(next) => {
          if (next <= today) setDate(next);
        }}
      />

      {conflict && (
        <p role="alert" className="text-xs text-[oklch(0.62_0.14_35)]">
          Ese día ya tiene una hoja registrada.
        </p>
      )}

      <SegmentedSubTabs
        items={[
          { id: 'full', label: 'Hoja completa' },
          { id: 'minimal', label: 'Hoja mínima' },
        ] as const}
        active={leafType}
        onChange={setLeafType}
        layoutId="leaf-edit-kind"
        ariaLabel="Tipo de hoja"
      />

      <input
        aria-label="Nota breve"
        placeholder="Nota breve (opcional)"
        maxLength={240}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        className="min-h-11 w-full rounded-xl bg-[var(--bg-inset)] px-3 text-sm text-[var(--ink)] placeholder:text-[var(--ink-faint)] focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      />

      {deleting && (
        <p role="alert" className="text-xs text-[var(--ink-soft)]">
          ¿Borrar esta hoja y su nota?
        </p>
      )}
    </div>
  );

  const actions = (
    <div className="app-sheet-actions">
      {original && (
        <Button
          type="button"
          variant={deleting ? 'danger' : 'quiet'}
          className="app-sheet-actions-start"
          onClick={() => {
            if (!deleting) return confirmDelete(true);
            record(original, { editLeaf: null });
            onClose();
          }}
        >
          {deleting ? 'Sí, borrar' : 'Borrar hoja'}
        </Button>
      )}
      {deleting ? (
        <Button type="button" variant="quiet" onClick={() => confirmDelete(false)}>
          Cancelar
        </Button>
      ) : (
        <Button
          type="button"
          variant="primary"
          disabled={conflict || date > today}
          className="disabled:opacity-40"
          onClick={() => {
            if (original) record(original, { editLeaf: { date, leafType, note: note.trim() } });
            else record(day, { leaf: leafType, note: note.trim() });
            onClose();
          }}
        >
          {original && habit.pendingReviews?.[original] ? 'Verificar y guardar' : 'Guardar'}
        </Button>
      )}
    </div>
  );

  if (!isDesktop) {
    return (
      <Sheet elevated open label={title} onClose={onClose} footer={actions}>
        {content}
      </Sheet>
    );
  }

  return (
    <Popover.Root open onOpenChange={(next) => { if (!next) onClose(); }}>
      <Popover.Portal>
        <Popover.Positioner
          anchor={target.anchor}
          side={openLeft ? 'left' : 'right'}
          sideOffset={10}
          className="z-[90]"
        >
          <Popover.Popup
            aria-label={title}
            className="max-h-[calc(100dvh-2rem)] w-84 overflow-auto rounded-3xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4"
          >
            {content}
            <div className="mt-3 border-t border-[var(--line)] pt-3">{actions}</div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
