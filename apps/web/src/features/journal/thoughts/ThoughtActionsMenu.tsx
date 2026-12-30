import { useState } from 'react';
import { BookmarkCheck, Copy, EyeOff, MoreHorizontal, Pin, RefreshCw, Trash2 } from 'lucide-react';
import type { Thought, ThoughtRereadMode } from '@laifos/core';
import { Button, IconButton } from '../../../components/ui/Controls';
import { Sheet } from '../../../components/ui/Sheet';
import { Popover } from '../../../components/ui/Popover';
import { getThoughtHeadline } from './thoughtContent';

export function ThoughtActionsMenu({
  thought,
  onTogglePin,
  onChangeMode,
  onDuplicate,
  onDelete,
}: {
  thought: Thought;
  onTogglePin?: (thought: Thought) => void | Promise<void>;
  onChangeMode?: (thought: Thought, mode: ThoughtRereadMode) => void | Promise<void>;
  onDuplicate?: (thought: Thought) => void | Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!onTogglePin && !onChangeMode && !onDuplicate && !onDelete) return null;

  const run = (fn?: () => void | Promise<void>) => {
    setMenuOpen(false);
    if (fn) void fn();
  };

  const currentMode = thought.rereadMode ?? 'context';

  return (
    <>
      <div className="relative">
        <IconButton
          type="button"
          onClick={() => setMenuOpen((prev) => !prev)}
          aria-label="Más opciones del escrito"
          aria-expanded={menuOpen}
          className="inline-flex size-9 items-center justify-center rounded-full text-[var(--ink-soft)] transition-colors hover:bg-[var(--bg-inset)] hover:text-[var(--ink)] sm:size-8"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </IconButton>

        <Popover open={menuOpen} onClose={() => setMenuOpen(false)} label="Opciones del escrito">
          <div className="flex min-w-52 flex-col gap-0.5 text-xs">
            {onChangeMode && (
              <>
                {currentMode !== 'untilReady' ? (
                  <button
                    type="button"
                    onClick={() => run(() => onChangeMode(thought, 'untilReady'))}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
                  >
                    <BookmarkCheck className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    <span>Tener a mano hasta superarlo</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => run(() => onChangeMode(thought, 'context'))}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
                    <span>Pasar a sugerencias por momento</span>
                  </button>
                )}
                {currentMode !== 'manual' ? (
                  <button
                    type="button"
                    onClick={() => run(() => onChangeMode(thought, 'manual'))}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
                  >
                    <EyeOff className="h-3.5 w-3.5 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
                    <span>No sugerir automáticamente</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => run(() => onChangeMode(thought, 'context'))}
                    className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
                  >
                    <RefreshCw className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
                    <span>Volver a sugerir por momento</span>
                  </button>
                )}
                <div className="my-1 border-t border-[var(--line)]" />
              </>
            )}

            {onTogglePin && (
              <button
                type="button"
                onClick={() => run(() => onTogglePin(thought))}
                className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
              >
                <Pin className={`h-3.5 w-3.5 shrink-0 ${thought.pinned ? 'text-[var(--accent)]' : 'text-[var(--ink-soft)]'}`} aria-hidden="true" />
                <span>{thought.pinned ? 'Quitar de fijados' : 'Fijar escrito'}</span>
              </button>
            )}

            {onDuplicate && (
              <button
                type="button"
                onClick={() => run(() => onDuplicate(thought))}
                className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left text-[var(--ink)] transition-colors hover:bg-[var(--bg-inset)]"
              >
                <Copy className="h-3.5 w-3.5 shrink-0 text-[var(--ink-soft)]" aria-hidden="true" />
                <span>Duplicar</span>
              </button>
            )}

            {onDelete && (
              <>
                {(onTogglePin || onDuplicate) && <div className="my-1 border-t border-[var(--line)]" />}
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setConfirmOpen(true);
                  }}
                  className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-left font-medium text-[var(--danger)] transition-colors hover:bg-[var(--bg-inset)]"
                >
                  <Trash2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{currentMode === 'untilReady' ? 'Ya lo superé, borrar' : 'Borrar escrito'}</span>
                </button>
              </>
            )}
          </div>
        </Popover>
      </div>

      {confirmOpen && onDelete && (
        <DeleteWritingSheet thought={thought} onDelete={onDelete} onClose={() => setConfirmOpen(false)} />
      )}
    </>
  );
}

export function DeleteWritingSheet({ thought, onDelete, onClose }: {
  thought: Thought;
  onDelete: (id: string) => void | Promise<void>;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const headline = getThoughtHeadline(thought);
  const currentMode = thought.rereadMode;
  const remove = async () => {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await onDelete(thought.id);
      onClose();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  };
  return (
    <Sheet heading={currentMode === 'untilReady' ? '¿Cerrar este tema y borrarlo?' : '¿Borrar este escrito?'}
      open
      onClose={() => { if (!busy) onClose(); }}
      label="Confirmar borrado de escrito"
      size="sm"
    
      footer={(
        <div className="app-sheet-actions">
          <Button type="button" variant="quiet" disabled={busy} onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="button"
            disabled={busy}
            onClick={remove}
            variant="danger"
          >
            {currentMode === 'untilReady' ? 'Cerrar y borrar' : 'Borrar escrito'}
          </Button>
        </div>
      )}
    >
      <div className="space-y-4">
        <div>
          <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
            Se eliminará «{headline}» junto con sus posdatas de tu bóveda. Esta acción no se puede deshacer. Las copias de seguridad anteriores no cambian.
          </p>
        </div>
        {failed && <p role="alert">No se pudo borrar. Vuelve a intentarlo.</p>}
      </div>
    </Sheet>
  );
}
