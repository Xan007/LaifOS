import { useState } from 'react';
import { Clock, Minus, Plus, X } from 'lucide-react';
import { Button, Chip, IconButton } from '../../components/ui/Controls';
import { Modal } from '../../components/ui/Modal';
import { DateGrid } from '../schedule/DateGrid';
import { civil, shift } from '../schedule/calendar';
import '../schedule/schedule.css';
import { buildEntryTimestamp, extractLocalTime } from './entryDate';
import { formatEntryDateLong } from './format';

const pad = (value: number) => String(value).padStart(2, '0');

type EditorProps = {
  date: string;
  createdAt?: string;
  onSave: (date: string, createdAt: string) => void;
  onCancel: () => void;
};

export function EntryDateEditor({ date, createdAt, onSave, onCancel }: EditorProps) {
  const today = civil();
  const initialTime = extractLocalTime(createdAt);
  const [draftDate, setDraftDate] = useState(date);
  const [draftTime, setDraftTime] = useState(initialTime);
  const [showTime, setShowTime] = useState(false);

  const [hour, minute] = draftTime.split(':').map(Number);
  const changed = draftDate !== date || draftTime !== initialTime;

  const shortcuts = [
    { label: 'Hoy', value: today },
    { label: 'Ayer', value: shift(today, -1) },
    { label: 'Anteayer', value: shift(today, -2) },
  ];

  function stepper(
    label: string,
    value: number,
    limit: number,
    update: (next: number) => void,
  ) {
    return (
      <div className="flex items-center">
        <IconButton
          type="button"
          variant="stepper"
          aria-label={`Restar ${label}`}
          onClick={() => update((value + limit - 1) % limit)}
        >
          <Minus size={15} />
        </IconButton>
        <span className="w-10 text-center text-sm font-semibold tabular-nums text-[var(--ink)]">
          {pad(value)}
        </span>
        <IconButton
          type="button"
          variant="stepper"
          aria-label={`Sumar ${label}`}
          onClick={() => update((value + 1) % limit)}
        >
          <Plus size={15} />
        </IconButton>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm font-medium text-[var(--ink)]">{formatEntryDateLong(draftDate)}</p>

      <div className="flex gap-1.5" role="group" aria-label="Atajos de fecha">
        {shortcuts.map((item) => (
          <Chip
            key={item.label}
            type="button"
            aria-pressed={draftDate === item.value}
            onClick={() => setDraftDate(item.value)}
            className="h-9 flex-1 cursor-pointer rounded-xl text-xs font-medium transition-colors hover:bg-[var(--bg-inset)] aria-pressed:bg-[var(--bg-inset)] aria-pressed:text-[var(--accent)]"
          >
            {item.label}
          </Chip>
        ))}
      </div>

      <div className="when border-t border-[var(--line)] pt-3">
        <DateGrid
          key={draftDate.slice(0, 7)}
          value={draftDate}
          pick={setDraftDate}
        />
      </div>

      <div className="border-t border-[var(--line)] pt-3">
        <Button
          type="button"
          onClick={() => setShowTime((open) => !open)}
          aria-expanded={showTime}
          className="flex min-h-10 w-full cursor-pointer items-center justify-between rounded-xl px-2 text-xs text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]"
        >
          <span className="flex items-center gap-2">
            <Clock size={14} />
            <span>Hora</span>
          </span>
          <span className="font-medium tabular-nums text-[var(--ink)]">{draftTime}</span>
        </Button>

        {showTime && (
          <div className="mt-2 flex items-center justify-evenly">
            {stepper('hora', hour, 24, (next) => setDraftTime(`${pad(next)}:${pad(minute)}`))}
            <span className="text-sm text-[var(--ink-soft)]">:</span>
            {stepper('minutos', minute, 60, (next) => setDraftTime(`${pad(hour)}:${pad(next)}`))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-2 pt-1">
        <Button type="button" variant="quiet" onClick={onCancel} className="min-h-10 rounded-xl px-3.5 text-xs">
          Cancelar
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!changed}
          onClick={() => onSave(draftDate, buildEntryTimestamp(draftDate, draftTime, createdAt))}
          className="min-h-10 rounded-xl px-4 text-xs font-medium disabled:opacity-40"
        >
          Guardar fecha
        </Button>
      </div>
    </div>
  );
}

export function EntryDateModal({
  open,
  date,
  createdAt,
  onSave,
  onClose,
}: {
  open: boolean;
  date: string;
  createdAt?: string;
  onSave: (date: string, createdAt: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal label="Cambiar fecha de la entrada" open={open} onClose={onClose} size="sm">
      <div data-sheet-grip className="workspace-header">
        <h2 className="workspace-title">Cambiar fecha</h2>
        <IconButton aria-label="Cerrar" variant="close" onClick={onClose}>
          <X size={16} />
        </IconButton>
      </div>
      {open && (
        <EntryDateEditor
          key={`${date}-${createdAt ?? ''}`}
          date={date}
          createdAt={createdAt}
          onSave={onSave}
          onCancel={onClose}
        />
      )}
    </Modal>
  );
}
