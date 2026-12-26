import { useState } from 'react';
import { Copy, MoreHorizontal, Pin, Trash2 } from 'lucide-react';
import type { Thought } from '@laifos/core';
import { Button, IconButton } from '../../../components/ui/Controls';
import { MotionSheet } from '../../../components/ui/MotionSheet';
import { Popover } from '../../../components/ui/Popover';
import { getThoughtHeadline } from './thoughtContent';

export function ThoughtActionsMenu({
  thought,
  onTogglePin,
  onDuplicate,
  onDelete,
}: {
  thought: Thought;
  onTogglePin?: (thought: Thought) => void | Promise<void>;
  onDuplicate?: (thought: Thought) => void | Promise<void>;
  onDelete?: (id: string) => void | Promise<void>;
}) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  if (!onTogglePin && !onDuplicate && !onDelete) return null;

  const run = (fn?: () => void | Promise<void>) => {
    setMenuOpen(false);
    if (fn) void fn();
  };

  const headline = getThoughtHeadline(thought);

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
          <div className="flex min-w-44 flex-col gap-0.5 text-xs">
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
                  <span>Borrar escrito</span>
                </button>
              </>
            )}
          </div>
        </Popover>
      </div>

      <MotionSheet
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        label="Confirmar borrado de escrito"
        size="sm"
      >
        <div className="space-y-4 p-5 sm:p-6">
          <div className="space-y-1.5">
            <h2 className="text-base font-semibold tracking-tight text-[var(--ink)]">
              ¿Borrar este escrito?
            </h2>
            <p className="text-xs leading-relaxed text-[var(--ink-soft)]">
              Se eliminará «{headline}» junto con sus posdatas. Esta acción no se puede deshacer.
            </p>
          </div>
          <div className="flex items-center justify-end gap-2">
            <Button type="button" variant="quiet" onClick={() => setConfirmOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={() => {
                setConfirmOpen(false);
                if (onDelete) void onDelete(thought.id);
              }}
              className="cursor-pointer rounded-full bg-[var(--danger)] px-4 py-2 text-xs font-medium text-[var(--accent-ink)] transition-opacity hover:opacity-90"
            >
              Borrar escrito
            </Button>
          </div>
        </div>
      </MotionSheet>
    </>
  );
}
