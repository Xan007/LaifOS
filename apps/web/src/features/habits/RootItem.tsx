import { useState, type FormEvent } from 'react';
import type { HabitRoot } from '@laifos/core';
import {
  Check,
  CornerDownRight,
  Pencil,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { Button, IconButton, Input } from '../../components/ui/Controls';
import { formatRootDate } from './rootHelpers';

interface Props {
  root: HabitRoot;
  selected?: boolean;
  replying?: boolean;
  isLatestInThread?: boolean;
  onSelect?: (id: string) => void;
  onReply: (root: HabitRoot) => void;
  onUpdate: (id: string, patch: Partial<Pick<HabitRoot, 'text' | 'status' | 'kind'>>) => void;
  onActivate: (id: string) => void;
  onDelete: (id: string) => void;
}

const textAction =
  'inline-flex min-h-9 items-center gap-1 rounded-full px-2.5 text-xs font-medium transition-colors';
const iconAction =
  'grid size-9 shrink-0 place-items-center rounded-full text-[var(--ink-soft)] hover:bg-[var(--bg-inset)] hover:text-[var(--ink)]';

export function RootItem({
  root,
  selected = false,
  replying = false,
  isLatestInThread = false,
  onSelect,
  onReply,
  onUpdate,
  onActivate,
  onDelete,
}: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(root.text);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isExperiment = root.kind === 'experiment';
  const isWorking = root.status === 'working';
  const isCrossed = root.status === 'crossed';
  const dateLabel = formatRootDate(root.createdAt);

  const statusLabel = isWorking
    ? 'Me funcionó'
    : !isExperiment
      ? isCrossed
        ? 'Antes me frenó'
        : 'Lo que me frenó'
      : isCrossed
        ? 'Probé'
        : 'Estoy probando';

  function handleSave(event: FormEvent) {
    event.preventDefault();
    const cleaned = draft.trim();
    if (!cleaned) return;
    onUpdate(root.id, { text: cleaned });
    setEditing(false);
  }

  function startEdit() {
    setDraft(root.text);
    setConfirmDelete(false);
    setEditing(true);
  }

  if (editing) {
    return (
      <form onSubmit={handleSave} className="space-y-2 py-1">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Tipo de raíz">
          <Button
            aria-pressed={!isExperiment}
            onClick={() => onUpdate(root.id, { kind: 'friction' })}
            className={`min-h-8 rounded-full px-3 text-xs font-medium ${
              !isExperiment
                ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
                : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            Freno
          </Button>
          <Button
            aria-pressed={isExperiment}
            onClick={() => onUpdate(root.id, { kind: 'experiment' })}
            className={`min-h-8 rounded-full px-3 text-xs font-medium ${
              isExperiment
                ? 'bg-[var(--bg-inset)] text-[var(--ink)]'
                : 'text-[var(--ink-soft)] hover:text-[var(--ink)]'
            }`}
          >
            Idea
          </Button>
        </div>
        <div className="flex items-center gap-2">
          <Input
            autoFocus
            value={draft}
            maxLength={1000}
            aria-label="Editar texto de la raíz"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                setDraft(root.text);
                setEditing(false);
              }
            }}
            className="h-11 min-w-0 flex-1 rounded-xl border border-[var(--line)] bg-[var(--bg-inset)] px-3 text-sm text-[var(--ink)]"
          />
          <Button
            type="submit"
            disabled={!draft.trim()}
            aria-label="Guardar cambios"
            className="grid size-11 shrink-0 place-items-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] disabled:opacity-40"
          >
            <Check size={16} />
          </Button>
          <IconButton
            aria-label="Cancelar edición"
            onClick={() => {
              setDraft(root.text);
              setEditing(false);
            }}
            className={iconAction}
          >
            <X size={16} />
          </IconButton>
        </div>
      </form>
    );
  }

  return (
    <div
      id={`root-${root.id}`}
      onClick={onSelect ? () => onSelect(root.id) : undefined}
      className={`flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5 rounded-xl px-2 py-1.5 -mx-2 transition-colors ${
        selected ? 'bg-[var(--bg-inset)]' : ''
      }`}
    >
      <div className="min-w-0 flex-[1_1_210px]">
        <div className="mb-0.5 flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`font-medium ${
              isCrossed ? 'text-[var(--ink-faint)]' : 'text-[var(--accent)]'
            }`}
          >
            {statusLabel}
          </span>
          {dateLabel && (
            <span className="text-[var(--ink-faint)]">{dateLabel}</span>
          )}
        </div>
        <p
          className={`wrap-anywhere ${
            isCrossed
              ? 'text-sm text-[var(--ink-soft)] line-through decoration-[var(--line)]'
              : isLatestInThread
                ? 'text-[15px] font-medium text-[var(--ink)]'
                : 'text-sm text-[var(--ink)]'
          }`}
        >
          {root.text}
        </p>
      </div>

      {confirmDelete ? (
        <div
          className="flex items-center gap-1"
          role="group"
          aria-label="Confirmar borrado"
          onClick={(e) => e.stopPropagation()}
        >
          <span className="mr-1 text-xs text-[var(--ink-soft)]">¿Borrar?</span>
          <Button
            onClick={() => onDelete(root.id)}
            className="min-h-9 rounded-full px-3 text-xs font-medium text-[var(--danger)] hover:bg-[var(--bg-elevated)]"
          >
            Sí
          </Button>
          <Button
            onClick={() => setConfirmDelete(false)}
            className="min-h-9 rounded-full px-3 text-xs font-medium text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)]"
          >
            No
          </Button>
        </div>
      ) : (
        <div
          className="flex flex-wrap items-center gap-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          {isExperiment && root.status !== 'working' && (
            <Button
              className={`${textAction} text-[var(--accent)] hover:bg-[var(--bg-elevated)]`}
              onClick={() => onUpdate(root.id, { status: 'working' })}
              title="Marcar como me funcionó"
              aria-label="Marcar como me funcionó"
            >
              <Check size={14} />
              {(isLatestInThread || selected) && <span>Me funcionó</span>}
            </Button>
          )}
          {root.status !== 'active' && (
            <IconButton
              aria-label={isWorking ? 'Seguir probando' : 'Retomar esta raíz'}
              title={isWorking ? 'Seguir probando' : 'Retomar'}
              onClick={() => (isWorking ? onUpdate(root.id, { status: 'active' }) : onActivate(root.id))}
              className={iconAction}
            >
              <RotateCcw size={14} />
            </IconButton>
          )}
          {!replying && (
            <Button
              className={`${textAction} text-[var(--ink-soft)] hover:bg-[var(--bg-elevated)] hover:text-[var(--ink)]`}
              onClick={() => onReply(root)}
              title={isExperiment ? 'Probar otra idea desde aquí' : 'Probar una idea para este freno'}
              aria-label={isExperiment ? 'Probar otra idea' : 'Probar una idea'}
            >
              <CornerDownRight size={14} />
              {isLatestInThread && <span>{isExperiment ? 'Otra idea' : 'Probar idea'}</span>}
            </Button>
          )}
          <IconButton
            aria-label="Editar raíz"
            title="Editar"
            onClick={startEdit}
            className={iconAction}
          >
            <Pencil size={14} />
          </IconButton>
          <IconButton
            aria-label="Borrar raíz"
            title="Borrar"
            onClick={() => setConfirmDelete(true)}
            className={`${iconAction} hover:text-[var(--danger)]`}
          >
            <Trash2 size={14} />
          </IconButton>
        </div>
      )}
    </div>
  );
}
